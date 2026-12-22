// #384: "Add a reduction to…", the contributors' way to write a reduction to a problem that is not
// in Reduce to. It sits apart from the real targets, lists any other problem by the textbook rule
// (an NP-complete problem is not offered targets in P), and hands over Redux's starter file.

import { expect, test } from "./fixtures";
import { gotoProblemDetail } from "./helpers";

const ID = "#workbench-add-reduction";

async function openDialog(page, problemName) {
  await gotoProblemDetail(page, problemName, { expect });
  await page.locator("#workbench-mode-reduce").click();
  await page.locator(`${ID}-open`).click();
  await expect(page.getByRole("dialog")).toBeVisible();
}

async function listedNames(page) {
  await page.locator(`${ID}-target`).click();
  const listbox = page.getByRole("listbox");
  await expect(listbox).toBeVisible();
  return listbox.getByRole("option").allTextContents();
}

test("3SAT offers other problems apart from Reduce to, without the ones in P, and hands over the starter file", async ({
  page,
}) => {
  await openDialog(page, "3SAT");
  await expect(page.getByRole("dialog")).toContainText("Add a reduction from 3SAT");
  await expect(page.locator(`${ID}-hidden`)).toContainText("problems in P are not listed");

  const names = await listedNames(page);
  expect(names.some((n) => n.startsWith("Sudoku"))).toBe(true);
  // A problem 3SAT already reduces to stays pickable, marked.
  expect(names).toContain("Clique(already has a reduction)");
  for (const p of [
    "DFA Acceptance",
    "Single Source Shortest Path Problem",
    "Minimum Spanning Tree",
  ])
    expect(names.some((n) => n.startsWith(p))).toBe(false);
  expect(names.some((n) => n.startsWith("3SAT"))).toBe(false);

  // Nothing to download until a problem is picked.
  await page.keyboard.press("Escape");
  await expect(page.locator(`${ID}-download`)).toBeDisabled();

  await page.locator(`${ID}-target`).fill("Sudoku");
  await page.getByRole("option", { name: "Sudoku" }).click();
  const download = page.locator(`${ID}-download`);
  await expect(download).toHaveAttribute(
    "href",
    "/api/redux/ProblemTemplate/reduction?problemFrom=SAT3&problemTo=SUDOKU&reductionName=SAT3+to+SUDOKU",
  );
  await page.locator(`${ID}-name`).fill("Sudoku from 3SAT");
  await expect(download).toHaveAttribute("href", /reductionName=Sudoku\+from\+3SAT$/);

  // The proxy lets the starter file through: a zip.
  const response = await page.request.get(await download.getAttribute("href"));
  expect(response.status()).toBe(200);
  expect((await response.body()).subarray(0, 2).toString()).toBe("PK");

  await expect(
    page.locator(`${ID}-guides`).getByRole("link", { name: "Contribute page" }),
  ).toHaveAttribute("href", "/contribute");

  // Closing it leaves Reduce to as it was: only real targets.
  await page.locator(`${ID}-close`).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a problem in P with no reductions still reaches the entry, and is offered NP-complete problems", async ({
  page,
}) => {
  await openDialog(page, "DFA Acceptance");
  await expect(page.locator(`${ID}-hidden`)).toHaveCount(0);
  const names = await listedNames(page);
  expect(names.some((n) => n.startsWith("3SAT"))).toBe(true);
  expect(names.some((n) => n.startsWith("Single Source Shortest Path Problem"))).toBe(true);
});

// #389: with nothing to reduce to, the page says so once and never asks for the disabled button.
test("Reduce on a problem with no reductions says so once, and doesn't say to press Reduce", async ({
  page,
}) => {
  await gotoProblemDetail(page, "DFA Acceptance", { expect });
  await page.locator("#workbench-mode-reduce").click();

  await expect(page.locator("#workbench-mode-note")).toContainText(
    "No reductions from DFA Acceptance are declared yet.",
  );
  await expect(page.getByText("This is the base picture of your instance.")).toBeVisible();
  await expect(
    page.getByText("No reductions from DFA Acceptance are declared yet.").filter({ visible: true }),
  ).toHaveCount(1);
  await expect(page.getByText(/Press Reduce/).filter({ visible: true })).toHaveCount(0);

  // No empty pane for a target that doesn't exist.
  await expect(page.getByText("not built yet").filter({ visible: true })).toHaveCount(0);

  // Solve still says which button animates the picture.
  await page.locator("#workbench-mode-solve").click();
  await expect(
    page.getByText(/^This is the base picture of your instance\. Press Solve/),
  ).toBeVisible();
});
