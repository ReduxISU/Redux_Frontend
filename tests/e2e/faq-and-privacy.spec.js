// tests/e2e/faq-and-privacy.spec.js
//
// #385: the FAQ on the Help page, and the Privacy Policy on the Contribute page, which each link
// straight to (/help#faq, /contribute#privacy-policy). The policy describes this site, so the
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

test("the FAQ's privacy link goes straight to the policy", async ({ page }) => {
  await page.goto("/help#faq");
  await page.locator("#faq a[href='/contribute#privacy-policy']").click();
  await expect(page).toHaveURL(/\/contribute#privacy-policy$/);
  const policy = page.locator("#privacy-policy");
  await expect(policy.getByRole("heading", { name: "Privacy Policy" })).toBeInViewport();
  await expect(policy).toContainText("Version 1.0");
  for (const { parts } of PRIVACY_POLICY) await expect(policy).toContainText(textOf(parts));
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

for (const path of ["/help", "/contribute"]) {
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
