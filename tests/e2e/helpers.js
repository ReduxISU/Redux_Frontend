// tests/e2e/helpers.js
//
// T30 (#39). Shared DOM helpers for the Home/detail specs. Kept out of
// tests/e2e/fixtures.js on purpose -- that file's only job is the `test`/
// `expect` wrapper itself (see its own header comment); this file is
// ordinary test-support code that happens to be reused across specs, no
// different in kind from a page-object module.
//
// Every helper here locates elements by the real ids/attributes the app
// itself renders (never a hardcoded problem name or count -- this issue's
// own done-when), matching this project's ground rule 4 that every
// interactive element gets a unique id.

/**
 * Stops the Home page's startup animation from playing, before any page
 * script runs.
 *
 * Every spec other than the splash's own wants this. The overlay is a real
 * full-screen element while it plays, so a click aimed at a card or a
 * checkbox underneath it would either be intercepted or silently skip the
 * animation instead, and every one of those specs would pay the animation's
 * running time for no coverage. tests/e2e/splash.spec.js deliberately does
 * NOT call this.
 *
 * Asks for reduced motion rather than pre-seeding storage. Since T43 (#65)
 * gained its per-server-boot gate, suppressing the splash through storage
 * would mean writing the current server's boot id, and a spec has no way to
 * know that id before the first page load -- it only arrives with the HTML.
 * `prefers-reduced-motion` is the app's own first-class way of never showing
 * the overlay (StartupSplash.js checks it before the first paint), so this
 * uses real behaviour instead of a test-only hook in production code.
 *
 * The trade-off: these specs now run with reduced motion on, so MUI's own
 * transitions are shortened or dropped under them too. That makes them
 * faster and less timing-dependent, and nothing outside splash.spec.js
 * asserts on animation, but it does mean they exercise the reduced-motion
 * presentation rather than the default one.
 */
export async function skipStartupSplash(page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
}

/**
 * Navigates to Home and waits for the initial catalog fetch to settle
 * (loading text gone from #home-result-count -- see pages/index.js's own
 * T30 comment on that id). Doesn't assert anything about the *result* --
 * callers check for cards, an empty state, or the error banner themselves.
 *
 * T43 (#65): also skips the startup animation, see skipStartupSplash. `path` opens Home with
 * a query (a shared link's filters).
 */
export async function gotoHomeAndWaitForLoad(page, { expect, path = "/" }) {
  await skipStartupSplash(page);
  await page.goto(path);
  await expect(page.locator("#home-result-count")).not.toContainText("Loading", {
    timeout: 20_000,
  });
  // #354: the filters' values come from the backend's tag vocabulary, a request of its own.
  await expect(page.locator('[id^="facet-"][id$="-loading"]')).toHaveCount(0);
}

/**
 * @returns the integer result count Home's own text currently reports
 *   (`"N problems"` / `"N problems match your filters"`), read fresh off
 *   the page rather than assumed -- this is how every test avoids
 *   hardcoding a catalog size.
 */
export async function readResultCount(page) {
  const text = (await page.locator("#home-result-count").textContent()) ?? "";
  const match = text.match(/^(\d+)/);
  if (!match) {
    throw new Error(`Couldn't parse a result count out of "${text}"`);
  }
  return Number(match[1]);
}

/**
 * Navigates Home -> the first complete problem's detail page by actually
 * clicking its card (only a complete problem's card renders as a real link
 * -- components/ProblemCatalogCard.js's own `isProblemComplete` gate), and
 * waits for the detail page's H1 to show that same name. Never assumes a
 * specific problem exists; whichever one the live catalog puts first is
 * used.
 * @returns {Promise<{name: string}>}
 */
export async function gotoFirstProblemDetail(page, { expect }) {
  await gotoHomeAndWaitForLoad(page, { expect });

  const firstCard = page.locator('a[id^="problem-card-"]').first();
  const name = await firstCard.getAttribute("aria-label");
  if (!name) {
    throw new Error(
      "No complete (linkable) problem card found on Home to open a detail page from.",
    );
  }

  // Clicks the card's own title text (its `<h3>`), not the card element's
  // default bounding-box center: a card also carries several tag chips
  // (Complexity Class/Problem Type, plus the labeled Solvers/Visualizations
  // rows), each independently clickable and each calling stopPropagation
  // (T57/#132) so a chip click toggles a filter instead of also navigating
  // the card. Depending on how many chips a given problem happens to carry,
  // the card's geometric center can land on one of those chips rather than
  // on blank card space, which would swallow the click this helper needs to
  // actually navigate. The title is never a chip and is always present,
  // so it's a reliable click target regardless of a problem's own tag count.
  await firstCard.locator("h3").click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return { name };
}

/**
 * Expands a sidebar facet group by its facet key, if it isn't already
 * expanded. Facet groups default to collapsed (components/FacetSidebar.js),
 * so any test that needs to click one of a group's checkboxes must open the
 * group first -- exactly what a real visitor would do.
 */
export async function expandFacetGroup(page, facetKey) {
  const toggle = page.locator(`#facet-${facetKey}-toggle`);
  if ((await toggle.getAttribute("aria-expanded")) !== "true") {
    await toggle.click();
  }
}

/**
 * Every sidebar facet checkbox currently on the page, with its real
 * server-computed count (components/FacetSidebar.js's own `data-count`,
 * T30's addition -- read as a DOM attribute, not parsed back out of the
 * "(N)" label text).
 * @returns {Promise<Array<{id: string, facetKey: string, optionKey: string, count: number}>>}
 */
export async function readFacetOptions(page) {
  const checkboxes = page.locator('nav[aria-label="Filter problems"] input[type="checkbox"]');
  const ids = await checkboxes.evaluateAll((elements) =>
    elements.map((el) => ({ id: el.id, count: Number(el.dataset.count) })),
  );
  return ids.map(({ id, count }) => {
    const match = id.match(/^facet-(.+)-option-(.+)$/);
    if (!match) {
      throw new Error(
        `Facet checkbox id "${id}" didn't match the expected facet-<key>-option-<key> shape`,
      );
    }
    const [, facetKey, optionKey] = match;
    return { id, facetKey, optionKey, count };
  });
}

/**
 * Picks a facet option whose real count is strictly between 0 and
 * `catalogSize` -- guarantees selecting it will actually narrow the result
 * set (some problems match, but not every problem does) rather than being a
 * no-op or a filter nothing matches, without ever naming a specific facet
 * or problem.
 * @param {Array} options From readFacetOptions.
 * @param {number} catalogSize The unfiltered total (readResultCount()
 *   before any filter is applied).
 * @param {Object} [constraints]
 * @param {string} [constraints.excludeFacetKey] Skip options from this
 *   facet -- used to guarantee two picks come from different categories.
 */
export function pickNarrowingOption(options, catalogSize, { excludeFacetKey } = {}) {
  const candidate = options.find(
    (option) =>
      option.count > 0 && option.count < catalogSize && option.facetKey !== excludeFacetKey,
  );
  if (!candidate) {
    throw new Error(
      "No facet option currently has a count strictly between 0 and the catalog size -- " +
        "can't pick a narrowing filter to test with.",
    );
  }
  return candidate;
}

// --- T39 (#97): helpers for the live Run and Verify specs ----------------

/**
 * Opens one named problem's detail page directly by URL and waits for its
 * H1 to appear (which only happens once useProblemDetail's fetch has
 * settled -- pages/[problem].js renders bare chrome until then).
 *
 * Deliberately different from `gotoFirstProblemDetail` above: the live
 * compute specs are pinned to one named problem on purpose (see
 * tests/e2e/live-compute.spec.js's header for why), so they cannot use the
 * "whichever problem comes first" navigation the rest of the suite does.
 *
 * `viz` / `solver` name a Visualization Type / Algorithm by display name, sent as the link's
 * `?viz=` / `?solver=`. #359: with neither, the page opens on the problem's declared defaults,
 * so a test that needs a particular picture or solver asks for it here.
 */
export async function gotoProblemDetail(page, problemName, { expect, viz, solver }) {
  const query = new URLSearchParams();
  if (viz) query.set("viz", viz);
  if (solver) query.set("solver", solver);
  const search = query.size ? `?${query}` : "";
  await page.goto(`/${encodeURIComponent(problemName)}${search}`);
  await expect(page.getByRole("heading", { level: 1, name: problemName })).toBeVisible({
    timeout: 20_000,
  });
}

/**
 * #229 opened one workbench panel ("details", "instance" or "result") from the rail. #303
 * (Board G) has no panels: the instance editor and the results are always on the page, and the
 * problem's details are the title's (i) card. So this brings the part into view and confirms it
 * shows: "instance" the editor, "result" the results list (Solve or Reduce), "verify" the Verify
 * tab's box (pressing the tab), and "details" the (i) card (pressing the (i)).
 */
export async function openPanel(page, panelKey, { expect }) {
  if (panelKey === "verify") {
    await page.locator("#workbench-mode-verify").click();
    await expect(page.locator("#workbench-mode-verify")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#workbench-verify-certificate")).toBeVisible();
    return;
  }
  if (panelKey === "details") {
    const card = page.locator("#problem-info-card");
    if (!(await card.isVisible())) await openInfoCard(page, "problem-info", { expect });
    await expect(card).toBeVisible();
    return;
  }
  const part = page.locator(
    panelKey === "instance" ? "#workbench-instance-full-instance" : "#workbench-results",
  );
  await part.scrollIntoViewIfNeeded();
  await expect(part).toBeVisible();
}

/**
 * Opens an (i) info card (`#{id}-button` and `#{id}-card`) with the mouse, and waits for it.
 *
 * A mouse hover opens the card on its own, and a click on an open card closes it, so a bare
 * click races the hover's render and can land on either a closed or an open card. This moves
 * the mouse off first (leaving the button clears a card closed by an earlier click), then
 * hovers and waits. A click after this reliably closes the card.
 */
export async function openInfoCard(page, id, { expect }) {
  const card = page.locator(`#${id}-card`);
  await page.mouse.move(0, 0);
  await page.locator(`#${id}-button`).hover();
  await expect(card).toBeVisible();
  return card;
}

/**
 * Selects a solver in the command bar's Solver dropdown by its displayed name rather than by
 * its position, and confirms it really is the selected one.
 *
 * The by-name part is T39's own done-when ("no test depends on which solver the catalog
 * happens to return first"). The dropdown starts on the first solver, so a test that just
 * pressed Run would silently be testing whatever solver the backend happened to list first,
 * which for many problems is an exponential brute force.
 */
export async function selectSolverByName(page, solverName, { expect }) {
  const button = page.locator("#workbench-solver-button");
  await button.click();
  await page
    .locator("#workbench-solver-listbox")
    .getByRole("option", { name: solverName, exact: true })
    .click();
  // #229 stage 2: the box also shows the solver's tags, so read the name on its own.
  await expect(page.locator("#workbench-solver-value")).toHaveText(solverName);
}

/**
 * Every place where a text of `svg` meets a line or a marker drawn in it, read off the screen.
 * A line is the centre line of a <line>, a <polyline>, a <polygon>, an M / L <path> or the
 * outline of a <rect> drawn with no fill; a marker is a filled <circle>, <rect> or <path> (a bar,
 * a cell, a dot, a startup mark, a badge) outside its own text's group, so a piece's body and
 * its own label never count. Transparent hit areas and the tints behind a picture
 * (`[data-layer="shade"]`) are neither.
 * Moved here from picture-renderers.spec.js for #215, whose Reduction View tests use it too.
 * @returns {Promise<string[]>} One line per collision; empty when every text is clear.
 */
export function drawnCollisions(page, svgSelector) {
  return page.locator(svgSelector).evaluate((svg) => {
    const found = [];
    const toScreen = (element, x, y) => {
      const point = svg.createSVGPoint();
      point.x = x;
      point.y = y;
      return point.matrixTransform(element.getScreenCTM());
    };
    const filled = (element) => {
      const fill = element.getAttribute("fill");
      return fill !== null && fill !== "none" && fill !== "transparent";
    };
    const stroked = (element) => {
      const stroke = element.getAttribute("stroke");
      return stroke !== null && stroke !== "none" && stroke !== "transparent";
    };
    const nameOf = (element) =>
      `${element.tagName}${[...element.attributes]
        .filter((attribute) => attribute.name.startsWith("data-"))
        .map((attribute) => `[${attribute.name}${attribute.value ? `=${attribute.value}` : ""}]`)
        .join("")}`;
    const inShade = (element) => element.closest('[data-layer="shade"]') !== null;
    const segments = [];
    const addPoints = (element, list, closed) => {
      const corners = list.map(([x, y]) => toScreen(element, x, y));
      const count = closed ? corners.length : corners.length - 1;
      for (let i = 0; i < count; i += 1) {
        segments.push({ element, a: corners[i], b: corners[(i + 1) % corners.length] });
      }
    };
    for (const element of svg.querySelectorAll("line, polyline, polygon, path, rect")) {
      if (inShade(element) || !stroked(element)) continue;
      const value = (name) => Number(element.getAttribute(name));
      if (element.tagName === "line") {
        addPoints(
          element,
          [
            [value("x1"), value("y1")],
            [value("x2"), value("y2")],
          ],
          false,
        );
      } else if (element.tagName === "polyline" || element.tagName === "polygon") {
        const list = element
          .getAttribute("points")
          .trim()
          .split(/\s+/)
          .map((pair) => pair.split(",").map(Number));
        addPoints(element, list, element.tagName === "polygon");
      } else if (element.tagName === "path" && !filled(element)) {
        // Each M starts a new run of L segments.
        const runs = [];
        for (const [, command, args] of element
          .getAttribute("d")
          .matchAll(/([MLml])\s*([-\d.,\s]+)/g)) {
          const [x, y] = args
            .trim()
            .split(/[\s,]+/)
            .map(Number);
          if (command === "M" || command === "m" || !runs.length) runs.push([]);
          runs.at(-1).push([x, y]);
        }
        for (const run of runs) addPoints(element, run, false);
      } else if (element.tagName === "rect" && !filled(element)) {
        const x = value("x");
        const y = value("y");
        const w = value("width");
        const h = value("height");
        addPoints(
          element,
          [
            [x, y],
            [x + w, y],
            [x + w, y + h],
            [x, y + h],
          ],
          true,
        );
      }
    }
    const markers = [...svg.querySelectorAll("circle, rect, path")].filter(
      (element) => filled(element) && !inShade(element),
    );
    // Whether the segment a-b passes through the box (shrunk half a pixel): Liang-Barsky.
    const crosses = ({ a, b }, box) => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      let t0 = 0;
      let t1 = 1;
      for (const [p, q] of [
        [-dx, a.x - (box.left + 0.5)],
        [dx, box.right - 0.5 - a.x],
        [-dy, a.y - (box.top + 0.5)],
        [dy, box.bottom - 0.5 - a.y],
      ]) {
        if (p === 0) {
          if (q < 0) return false;
        } else {
          const t = q / p;
          if (p < 0) t0 = Math.max(t0, t);
          else t1 = Math.min(t1, t);
          if (t0 > t1) return false;
        }
      }
      return true;
    };
    const meets = (a, b) =>
      a.left < b.right - 0.5 &&
      b.left < a.right - 0.5 &&
      a.top < b.bottom - 0.5 &&
      b.top < a.bottom - 0.5;
    for (const text of svg.querySelectorAll("text")) {
      if (!text.textContent.trim()) continue;
      const box = text.getBoundingClientRect();
      const own = text.parentElement;
      for (const segment of segments) {
        if (!own.contains(segment.element) && crosses(segment, box)) {
          found.push(`"${text.textContent}" is crossed by ${nameOf(segment.element)}`);
        }
      }
      for (const marker of markers) {
        if (marker.parentElement.contains(text)) continue;
        if (meets(marker.getBoundingClientRect(), box)) {
          found.push(`"${text.textContent}" meets ${nameOf(marker)}`);
        }
      }
    }
    return found;
  });
}

/**
 * #303 stage 2: Reduce is a Reduce -> Solve -> Verify stepper. This presses Reduce (the target is
 * built and the bar moves to the Solve stage), then Solve through <target> (the target is solved
 * and its answer mapped back; the bar moves to Verify). The two are the one Run of #215's
 * Reduction View before the stepper: afterwards the view walks Build, Solve and Map back.
 */
export async function reduceAndSolve(page, { expect }) {
  await page.locator("#workbench-run").click();
  await expect(page.locator("#workbench-stage-solve")).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#workbench-run")).toBeEnabled();
  await page.locator("#workbench-run").click();
  await expect(page.locator("#workbench-stage-verify")).toHaveAttribute("aria-current", "step");
}

/**
 * #303 stage 2: back to the Reduce stage (from wherever the stepper is) and Reduce again; the bar
 * moves to the Solve stage again. Before the stepper this was a second click on Run.
 * #303: a build of the same instance is done ("Reduced", inactive), so this first toggles a
 * trailing space on the instance, which makes it another build without changing what it says.
 */
export async function reduceAgain(page, { expect }) {
  await touchInstance(page);
  const reduce = page.locator("#workbench-stage-reduce");
  if ((await reduce.getAttribute("aria-current")) !== "step") await reduce.click();
  await expect(reduce).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#workbench-run")).toBeEnabled();
  await page.locator("#workbench-run").click();
  await expect(page.locator("#workbench-stage-solve")).toHaveAttribute("aria-current", "step");
}

/**
 * #303: edits the instance without changing its meaning (a trailing space, added or taken off),
 * so a done Solve or Reduce is its action again.
 */
export async function touchInstance(page) {
  const input = page.locator("#workbench-instance-full-instance");
  const text = await input.inputValue();
  await input.fill(text.endsWith(" ") ? text.slice(0, -1) : `${text} `);
}

/** reduceAgain, then Solve through the target (reduceAndSolve's second half). */
export async function rerunReduction(page, { expect }) {
  await reduceAgain(page, { expect });
  await expect(page.locator("#workbench-run")).toBeEnabled();
  await page.locator("#workbench-run").click();
  await expect(page.locator("#workbench-stage-verify")).toHaveAttribute("aria-current", "step");
}

/** The answers answerViewCertificates gives unless told otherwise. */
export const VIEW_TARGET_ANSWER = "(the target's answer)";
export const VIEW_MAPPED_ANSWER = "(the answer mapped back)";

/**
 * #303 stage 4: after a Reduction View's Solve, the workbench asks for the certificates behind
 * it (the view says what its solver found only in captions): ProblemProvider/solve on the target
 * instance, then ProblemProvider/mapSolutionBack. A spec that answers reductionView with a
 * capture answers those too, here, so they never reach the real backend with a captured
 * instance. Call it before the spec's own routes: a route added later wins.
 */
export async function answerViewCertificates(
  page,
  { target = VIEW_TARGET_ANSWER, mapped = VIEW_MAPPED_ANSWER } = {},
) {
  await page.route(/\/api\/redux\/ProblemProvider\/solve\?/, (route) =>
    route.fulfill({ json: target }),
  );
  await page.route(/\/api\/redux\/ProblemProvider\/mapSolutionBack\?/, (route) =>
    route.fulfill({ json: mapped }),
  );
}

/**
 * #303 (Board G polish): opens one of the collapsible sections at the bottom of the page, under
 * the results ("gadgets": the Gadgets list with the Reduction View's Plain / Color switch and
 * its link line). Does nothing when it is open.
 */
export async function openBottomSection(page, key) {
  const toggle = page.locator(`#workbench-result-${key}-toggle`);
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
}

/** Jumps the Reduction View to a phase with its button above the step controls. */
export async function clickPhase(page, phase) {
  await page.locator(`#workbench-phases-${phase}`).click();
}
