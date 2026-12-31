// tests/e2e/faq-and-privacy.spec.js
//
// #385: the FAQ on the Help page (/help#faq), and the Privacy Policy (/privacy), which the FAQ, the
// Contribute page and every page's footer link to. The policy describes this site, so the
// parts of it a change here could make untrue are checked against what the site does.

import { FAQ } from "../../data/helpContent";
import { PRIVACY_POLICY } from "../../data/privacyPolicy";
import { expect, test } from "./fixtures";
import { skipStartupSplash } from "./helpers";

/** A paragraph's text, as the page shows it. */
const textOf = (parts) =>
  parts.map((part) => (typeof part === "string" ? part : part.label)).join("");

test.beforeEach(async ({ page }) => {
  await skipStartupSplash(page);
  // The tutorial video's own requests have nothing to do with these tests (see tags.spec.js).
  await page.route(/youtube(-nocookie)?\.com|ytimg\.com|googlevideo\.com/, (route) =>
    route.fulfill({ status: 204, body: "" }),
  );
});

test("the Help page answers every question, each under its own heading", async ({ page }) => {
  await page.goto("/help#faq");
  await expect(page.locator("#faq")).toBeInViewport();
  await expect(page.locator("#faq h3")).toHaveText(FAQ.map(({ question }) => question));
  for (const { key, answer } of FAQ) {
    await expect(page.locator(`#faq-${key} p`)).toHaveText(answer.map(textOf));
  }
  // This site's pages open in place, others in a new tab.
  await expect(page.locator("#faq a[href='/reduction-graph']")).not.toHaveAttribute("target", /./);
  await expect(page.locator("#faq a[href^='https://github.com']")).toHaveAttribute(
    "target",
    "_blank",
  );
});

test("the Privacy Policy has its own page, with every part under its heading", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.locator("h1")).toHaveText("Privacy Policy");
  await expect(page.locator("#privacy-policy h2")).toHaveText(
    PRIVACY_POLICY.map(({ heading }) => heading),
  );
  for (const { key, parts } of PRIVACY_POLICY) {
    await expect(page.locator(`#privacy-${key} p`)).toHaveText(textOf(parts));
  }
});

for (const [from, link] of [
  ["/help", "#faq a[href='/privacy']"],
  ["/contribute", "#contribute-privacy-link-1"],
  ["/aboutus", "#site-footer-privacy-link"],
]) {
  test(`${from} links to the Privacy Policy`, async ({ page }) => {
    await page.goto(from);
    await page.locator(link).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.locator("h1")).toHaveText("Privacy Policy");
  });
}

test("Back on the Privacy Policy returns to the page the visitor came from", async ({ page }) => {
  await page.goto("/aboutus");
  await page.locator("#site-footer-privacy-link").click();
  await expect(page).toHaveURL(/\/privacy$/);
  const back = page.locator("#privacy-back");
  await expect(back).toHaveAccessibleName("Back");
  // The footer's own link, pressed while already here, is not a page to go back to.
  await page.locator("#site-footer-privacy-link").click();
  await back.click();
  await expect(page).toHaveURL(/\/aboutus$/);
});

test("Back on a Privacy Policy opened directly goes to the main page", async ({ page }) => {
  await page.goto("/privacy");
  const back = page.locator("#privacy-back");
  await expect(back).toHaveAccessibleName("Back to problems");
  await back.click();
  await expect(page).toHaveURL((url) => url.pathname === "/");
});

test("as the policy says, the site sets no cookies and embeds YouTube in its privacy mode", async ({
  page,
  context,
  baseURL,
}) => {
  await page.goto("/contribute");
  await expect(page.locator("iframe")).toHaveAttribute(
    "src",
    /^https:\/\/www\.youtube-nocookie\.com\/embed\//,
  );
  expect(await context.cookies(baseURL)).toEqual([]);
});

for (const path of ["/help", "/contribute", "/privacy"]) {
  test(`${path} does not scroll sideways on a 320 px phone`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(path);
    await expect(page.locator("#site-footer")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });
}
