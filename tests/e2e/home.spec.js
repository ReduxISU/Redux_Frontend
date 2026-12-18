// tests/e2e/home.spec.js
//
// T30 (#39). Covers the issue's Home-page bullets: renders cards, search
// narrows results, a filter narrows results and updates counts, filters
// across two categories narrow rather than widen, and chips + "Clear all."
//
// Also checks the cards' "Visualizations:" row: it names each visualization's
// picture type (data/taxonomy.js's derivePictureTypeOption), and a type this
// site has no label for still shows, as Unclassified. A card needs a solver and
// a verifier to be a link; a visualization is not required.
//
// Every count used below is read off the live page (helpers.js), never
// written as a literal -- the done-when is explicit that a test asserting a
// specific catalog size breaks the day someone adds a problem.

import { expect, test } from "./fixtures";
import {
  expandFacetGroup,
  gotoHomeAndWaitForLoad,
  pickNarrowingOption,
  readFacetOptions,
  readResultCount,
} from "./helpers";

test("the Home page renders cards", async ({ page }) => {
  await gotoHomeAndWaitForLoad(page, { expect });

  // Matches whichever id the error banner currently has -- `main` has
  // `catalog-error-banner` as of this task; T29 (#38, a sibling branch off
  // the same `main` this task also branched from) renames it to the shared
  // `backend-error-banner` once it merges. Checking for its absence under
  // either name means this assertion doesn't need updating either way.
  await expect(page.locator("#backend-error-banner, #catalog-error-banner")).toHaveCount(0);
  await expect(page.locator('[id^="problem-card-"]').first()).toBeVisible();
});

test("search narrows the results to the searched-for problem", async ({ page }) => {
  await gotoHomeAndWaitForLoad(page, { expect });

  const initialCount = await readResultCount(page);
  const firstCard = page.locator('a[id^="problem-card-"]').first();
  const problemName = await firstCard.getAttribute("aria-label");
  expect(problemName).toBeTruthy();

  await page.locator("#search-bar-input").fill(problemName);

  await expect(page.locator("#home-result-count")).not.toContainText("Loading");
  const narrowedCount = await readResultCount(page);
  expect(narrowedCount).toBeGreaterThan(0);
  expect(narrowedCount).toBeLessThanOrEqual(initialCount);
  await expect(page.locator(`[id^="problem-card-"][aria-label="${problemName}"]`)).toBeVisible();
});

test("ticking a filter narrows the results and updates the count", async ({ page }) => {
  await gotoHomeAndWaitForLoad(page, { expect });

  const catalogSize = await readResultCount(page);
  const options = await readFacetOptions(page);
  const option = pickNarrowingOption(options, catalogSize);

  await expandFacetGroup(page, option.facetKey);
  await page.locator(`#${option.id}`).check();

  await expect(page.locator("#home-result-count")).toContainText(String(option.count));
  const narrowedCount = await readResultCount(page);
  expect(narrowedCount).toBe(option.count);
  expect(narrowedCount).toBeLessThan(catalogSize);
});

test("filters across two categories narrow rather than widen", async ({ page }) => {
  await gotoHomeAndWaitForLoad(page, { expect });

  const catalogSize = await readResultCount(page);
  const options = await readFacetOptions(page);
  const first = pickNarrowingOption(options, catalogSize);

  await expandFacetGroup(page, first.facetKey);
  await page.locator(`#${first.id}`).check();
  await expect(page.locator("#home-result-count")).toContainText(String(first.count));
  const afterFirst = await readResultCount(page);
  expect(afterFirst).toBe(first.count);

  // Facet option counts are computed against the full index regardless of
  // which filters are already active (hooks/useCatalogFilters.js's own
  // header comment), so `options` read before checking the first box is
  // still valid for picking the second one.
  const second = pickNarrowingOption(options, catalogSize, { excludeFacetKey: first.facetKey });
  await expandFacetGroup(page, second.facetKey);
  await page.locator(`#${second.id}`).check();
  await expect(page.locator(`#${second.id}`)).toBeChecked();

  // AND-across-facets: adding a second category's filter must never
  // increase the result count past what the first filter alone produced --
  // it may legitimately stay the same (every problem matching the first
  // filter also happens to match the second) rather than strictly
  // decreasing, so this only asserts non-increase, never inequality.
  const afterBoth = await readResultCount(page);
  expect(afterBoth).toBeLessThanOrEqual(afterFirst);
  expect(afterBoth).toBeLessThanOrEqual(second.count);
});

test("chips appear for active filters, and Clear all empties everything", async ({ page }) => {
  await gotoHomeAndWaitForLoad(page, { expect });

  const catalogSize = await readResultCount(page);
  const options = await readFacetOptions(page);
  const option = pickNarrowingOption(options, catalogSize);

  await expandFacetGroup(page, option.facetKey);
  await page.locator(`#${option.id}`).check();

  const removeButton = page.locator(
    `#active-filter-chip-${option.facetKey}-${option.optionKey}-remove`,
  );
  await expect(removeButton).toBeVisible();

  await page.locator("#active-filter-chips-clear-all").click();

  await expect(removeButton).toHaveCount(0);
  await expect(page.locator(`#${option.id}`)).not.toBeChecked();
  await expect(page.locator("#home-result-count")).toContainText(String(catalogSize));
});

test("a problem with a solver and verifier but no visualization is still a link to its page", async ({
  page,
}) => {
  // Every real problem has a visualization today, so this takes 3SAT's away in the catalog.
  const withoutSat3Pictures = (body) => {
    for (const [problemCode, names] of Object.entries(body)) {
      if (names.some((name) => name.startsWith("Sat3"))) {
        body[problemCode] = names.filter((name) => !name.startsWith("Sat3"));
      }
    }
    return body;
  };
  await page.route(/\/api\/redux\/Navigation\/Batch\/allVisualizations(?=\?|$)/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: withoutSat3Pictures(await response.json()) });
  });

  await gotoHomeAndWaitForLoad(page, { expect });

  const card = page.locator("a#problem-card-3sat");
  await expect(card).toBeVisible();
  await expect(card).toContainText("No visualizations");
  await card.click();
  await expect(page.getByRole("heading", { level: 1, name: "3SAT" })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.locator("#workbench-source-picture")).toContainText(
    "This problem has no visualization this site can draw yet.",
  );
  await expect(page.locator("#workbench-source-type-button")).toHaveCount(0);
});

test("a visualization type the site has no label for still shows, as Unclassified", async ({
  page,
}) => {
  // One handwritten stand-in visualization on every problem, with a picture type and a legacy
  // type neither of data/taxonomy.js's maps knows. Every problem comes from allProblems, not
  // allVisualizations' own keys: a backend can leave a problem with no visualization out of
  // allVisualizations altogether (CSharpAPI does).
  const HANDWRITTEN_VIZ = "E2eHandwrittenVisualization";
  await page.route(/\/api\/redux\/Navigation\/Batch\/allVisualizations(?=\?|$)/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const allProblemsUrl = route
      .request()
      .url()
      .replace(/allVisualizations(?=\?|$)/, "allProblems");
    const problemCodes = await (await page.request.get(allProblemsUrl)).json();
    for (const problemCode of problemCodes) {
      body[problemCode] = [...(body[problemCode] ?? []), HANDWRITTEN_VIZ];
    }
    await route.fulfill({ response, json: body });
  });
  await page.route(/\/api\/redux\/Navigation\/Batch\/allInfo(?=\?|$)/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body[HANDWRITTEN_VIZ] = {
      visualizationName: "Handwritten (test stand-in)",
      visualizationType: "E2eHandwrittenType",
      pictureType: "E2eHandwrittenPicture",
    };
    await route.fulfill({ response, json: body });
  });

  await gotoHomeAndWaitForLoad(page, { expect });

  const catalogSize = await readResultCount(page);
  await expect(page.locator('[id$="-tag-visualizationType-unclassified"]')).toHaveCount(
    catalogSize,
  );
  await expect(page.locator('[id^="problem-card-"]').getByText("No visualizations")).toHaveCount(0);
  const unclassified = (await readFacetOptions(page)).find(
    (option) => option.facetKey === "visualizationType" && option.optionKey === "unclassified",
  );
  expect(unclassified?.count).toBe(catalogSize);
});

// #354: every filter value, label and description comes from the backend's tag vocabulary.
test("the filters show the backend's values and labels, only ones in use, with descriptions", async ({
  page,
}) => {
  const vocabularyResponse = page.waitForResponse(
    /\/api\/redux\/Navigation\/TagVocabulary(?=\?|$)/,
  );
  await gotoHomeAndWaitForLoad(page, { expect });
  const vocabulary = await (await vocabularyResponse).json();

  const options = await readFacetOptions(page);
  expect(options.length).toBeGreaterThan(0);
  // No "(0)" option: a value nothing is tagged with yet is left off, not shown as "none exist".
  expect(options.filter((option) => option.count === 0)).toEqual([]);

  // Solver Complexity reads each solver's complexityGroup, labelled from the vocabulary.
  const groupLabels = new Map(vocabulary.complexityGroup.map((value) => [value.label, value]));
  await expandFacetGroup(page, "solverComplexity");
  const complexityOptions = options.filter((option) => option.facetKey === "solverComplexity");
  expect(complexityOptions.length).toBeGreaterThan(0);
  for (const option of complexityOptions) {
    const label = page.locator(`label:has(#${option.id})`);
    const text = (await label.textContent()) ?? "";
    const name = text.replace(/\s*\(\d+\)[\s\S]*$/, "").trim();
    expect(groupLabels.has(name), `"${name}" is a ComplexityGroup label`).toBe(true);
    // The description is the checkbox's accessible description.
    const describedBy = await page.locator(`#${option.id}`).getAttribute("aria-describedby");
    await expect(page.locator(`#${describedBy}`)).toHaveText(groupLabels.get(name).description);
  }

  // The Complexity Class group headings come from the vocabulary's groups.
  await expandFacetGroup(page, "complexityClass");
  await expect(page.locator("#facet-complexityClass-group-Classical")).toBeVisible();
});

test("a shared link's filter that matches nothing still shows and can be removed", async ({
  page,
}) => {
  // A value the backend lists that no problem has yet, read off the live page (none written as a
  // literal: which values are in use changes as the catalog grows).
  const vocabularyResponse = page.waitForResponse(
    /\/api\/redux\/Navigation\/TagVocabulary(?=\?|$)/,
  );
  await gotoHomeAndWaitForLoad(page, { expect });
  const vocabulary = await (await vocabularyResponse).json();
  const offered = new Set((await readFacetOptions(page)).map((option) => option.id));
  const facetVocabulary = { solverType: "solverType", solverComplexity: "complexityGroup" };
  let unused = null;
  for (const [facetKey, vocabularyKey] of Object.entries(facetVocabulary)) {
    for (const { name } of vocabulary[vocabularyKey]) {
      const key = name.charAt(0).toLowerCase() + name.slice(1);
      if (!offered.has(`facet-${facetKey}-option-${key}`)) unused ??= { facetKey, key };
    }
  }
  test.skip(!unused, "every Solver Type and Solver Complexity value is in use");

  await gotoHomeAndWaitForLoad(page, {
    expect,
    path: `/?${unused.facetKey}=${unused.key},noSuchValue`,
  });
  // Not in the backend's vocabulary at all: dropped once the vocabulary arrives.
  await expect(
    page.locator(`#active-filter-chip-${unused.facetKey}-noSuchValue-remove`),
  ).toHaveCount(0);
  // In the vocabulary but matching nothing: still shown, at (0), so it can be removed.
  await expect(page.locator("#home-result-count")).toHaveText(/^0 /);
  await expandFacetGroup(page, unused.facetKey);
  const checkbox = page.locator(`#facet-${unused.facetKey}-option-${unused.key}`);
  await expect(checkbox).toBeChecked();
  await expect(checkbox).toHaveAttribute("data-count", "0");
  const remove = page.locator(`#active-filter-chip-${unused.facetKey}-${unused.key}-remove`);
  await expect(remove).toBeVisible();
  await remove.click();
  await expect(remove).toHaveCount(0);
  await expect(checkbox).toHaveCount(0);
});
