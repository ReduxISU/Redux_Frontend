// tests/e2e/tags.spec.js
//
// #354: the tag reference (pages/tags.js) lists every value of every tag the backend has,
// used or not, from the same vocabulary the filters read.

import { expect, test } from "./fixtures";

test("the tag reference lists every value the backend has, with its description", async ({
  page,
}) => {
  const vocabularyResponse = page.waitForResponse(
    /\/api\/redux\/Navigation\/TagVocabulary(?=\?|$)/,
  );
  await page.goto("/tags");
  const vocabulary = await (await vocabularyResponse).json();
  await expect(page.locator("#tags-loading")).toHaveCount(0);

  for (const [vocabularyKey, values] of Object.entries(vocabulary)) {
    const section = page.locator(`#tags-section-${vocabularyKey}`);
    await expect(section).toBeVisible();
    await expect(section.locator('[id^="tags-value-"]')).toHaveCount(values.length);
  }
  const [first] = vocabulary.complexityClass;
  const firstValue = page.locator(`[id^="tags-value-complexityClass-"]`).first();
  await expect(firstValue).toContainText(first.label);
  await expect(firstValue).toContainText(first.description);
});

test("the Contribute page links to the tag reference", async ({ page }) => {
  // The page's embedded tutorial video phones home to its own /api/..., which the fixture
  // would take for this app's own API; it has nothing to do with this test.
  await page.route(/youtube(-nocookie)?\.com|ytimg\.com|googlevideo\.com/, (route) =>
    route.fulfill({ status: 204, body: "" }),
  );
  await page.goto("/contribute");
  await page.locator("#contribute-tags-link").click();
  await expect(page).toHaveURL(/\/tags$/);
  await expect(page.locator("h1")).toHaveText("Tags");
});
