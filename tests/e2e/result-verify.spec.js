// tests/e2e/result-verify.spec.js
//
// #229 stage 3: the Result & Verify panel. #303 (Board G) moved Verify to its own tab, and
// stage 4 gave it Board G's task bar: the Verifier dropdown, the answer to check with its format,
// and Check where Solve's button is; the verdict is a result row. Verify before any Run, Check it
// in Verify (Solve's answer, checked in the Verify tab), Check keeping the solved picture and its
// current step, no "Show where it fails" until Redux can draw a certificate, an unreadable
// certificate showing only its error, Reduce's Verify stage (locked until Reduce and Solve are
// done, then two checks prefilled from Solve), the target instance in the results, and Map a
// solution across (now in Reduce's Verify stage, filling the target's answer).
//
// The catalog comes from the real backend, like the rest of the suite. Every compute request
// (solve, visualize, visualizeReduction, reduce, mapSolution, verify) is answered here, for the
// same two reasons workbench.spec.js gives: these tests are about the page's state, and the
// proxy allows only 10 compute requests a minute.
//
// Drawing a certificate on the picture: no Redux endpoint does that yet, so the workbench
// shows the verdict, keeps the picture as it is, and hides "Show where it fails" (#303;
// components/workbench/Workbench.js, CERTIFICATE_DRAWING_SUPPORTED). The tests below pin that
// fallback; the button and its Back half can only be tested once the backend can draw a
// certificate.

import { expect, test } from "./fixtures";
import { gotoProblemDetail, openPanel } from "./helpers";

const PROBLEM = "3SAT";
// #386: the Showing line names the problem, and once solved the solver that solved it.
const NOT_RUN = `${PROBLEM}, not solved yet: the instance before any solver runs`;
const ANSWER = "(x1:True,x2:False,x3:True)";
const WRONG = "(x1:False,x2:True,x3:False)";
const UNREADABLE = "x1 maybe";
const TARGET_INSTANCE = "(({a,b,c},{{a,b},{b,c},{a,c}}),3)";
const MAPPED = "{a,b,c}";
const DRAWING_REASON = "Redux can't draw a certificate on this picture yet.";

const VISUALIZE_REQUEST = /\/api\/redux\/ProblemProvider\/visualize\?/;
const VISUALIZE_REDUCTION_REQUEST = /\/api\/redux\/ProblemProvider\/visualizeReduction/;
const SOLVE_REQUEST = /\/api\/redux\/ProblemProvider\/solve/;
const REDUCE_REQUEST = /\/api\/redux\/ProblemProvider\/reduce\?/;
const MAP_REQUEST = /\/api\/redux\/ProblemProvider\/mapSolution/;
const VERIFY_REQUEST = /\/api\/redux\/ProblemProvider\/verify/;

function satFrame(firstColor) {
  return {
    clauses: [
      {
        id: "0",
        literals: [
          { id: "0-0", literal: "x1", color: firstColor },
          { id: "0-1", literal: "!x2", color: "Background" },
          { id: "0-2", literal: "x3", color: "Background" },
        ],
      },
    ],
  };
}

/**
 * Answers every compute request. `verify` records each verify request's verifier and body;
 * the verdict is True for ANSWER and MAPPED, a 400 certificate_parse_error for UNREADABLE and
 * False for anything else.
 */
async function answerCompute(page) {
  const verifyCalls = [];
  await page.route(VISUALIZE_REQUEST, (route) =>
    route.fulfill({
      json: [satFrame("Background"), satFrame("ElementHighlight"), satFrame("Solution")],
    }),
  );
  await page.route(SOLVE_REQUEST, (route) => route.fulfill({ json: ANSWER }));
  await page.route(VISUALIZE_REDUCTION_REQUEST, (route) =>
    route.fulfill({ json: [satFrame("Background"), satFrame("Solution")] }),
  );
  await page.route(REDUCE_REQUEST, (route) =>
    route.fulfill({ json: { reductionTo: { instance: TARGET_INSTANCE } } }),
  );
  await page.route(MAP_REQUEST, (route) => route.fulfill({ json: MAPPED }));
  await page.route(VERIFY_REQUEST, (route) => {
    const url = new URL(route.request().url());
    const body = route.request().postDataJSON();
    verifyCalls.push({ verifier: url.searchParams.get("verifier"), ...body });
    if (body.certificate === UNREADABLE) {
      return route.fulfill({
        status: 400,
        json: {
          error: "certificate_parse_error",
          problem: "SAT3",
          expected: "Comma-separated variable:Boolean pairs.",
          detail: "x1 has no True or False value.",
        },
      });
    }
    const valid = body.certificate === ANSWER || body.certificate === MAPPED;
    return route.fulfill({ json: valid ? "True" : "False" });
  });
  return verifyCalls;
}

const certificateBox = (page) => page.locator("#workbench-verify-certificate");
const checkButton = (page) => page.locator("#workbench-run");
// #303: the verdict is a result row; the picture shows no verdict line of its own (one would
// come back only with "Show where it fails", once Redux can draw a certificate).
const verdict = (page) => page.locator("#workbench-verdict");
const verdictRow = (page) => page.locator("#workbench-result-rows-verdict");
const overlayButton = (page) => page.locator("#workbench-verdict-overlay");

async function check(page, certificate) {
  await certificateBox(page).fill(certificate);
  await checkButton(page).click();
}

test("Verify works before any Run and leaves the default picture as it is", async ({ page }) => {
  const verifyCalls = await answerCompute(page);
  await gotoProblemDetail(page, PROBLEM, { expect });
  await openPanel(page, "result", { expect });
  await expect(page.locator("#workbench-result-empty")).toHaveText(
    "No run yet: press Solve for an answer.",
  );
  await openPanel(page, "verify", { expect });

  await expect(page.locator("#workbench-verifier-value")).not.toBeEmpty();
  await expect(page.locator("#workbench-verify-certificate-hint")).toContainText("Format:");
  await expect(checkButton(page)).toHaveText("Check");
  await expect(page.locator("#workbench-result-empty")).toHaveText(
    "Nothing checked yet: type an answer and press Check.",
  );

  await check(page, ANSWER);
  await expect(verdictRow(page)).toHaveAttribute("data-tone", "ok");
  await expect(verdictRow(page)).toContainText("Valid:");
  await expect(verdict(page)).toHaveCount(0);
  expect(verifyCalls.at(-1).certificate).toBe(ANSWER);

  // Nothing ran, so the Showing text is unchanged, and the picture says why the certificate
  // is not drawn on it. A verdict before a Run never offers the overlay button.
  await expect(page.locator("#workbench-showing")).toHaveText(NOT_RUN);
  await expect(page.locator("#workbench-note")).toContainText(DRAWING_REASON);
  await expect(page.locator("#workbench-source-picture")).toHaveAttribute(
    "data-picture-kind",
    "frame",
  );
  await expect(overlayButton(page)).toHaveCount(0);

  await check(page, WRONG);
  await expect(verdictRow(page)).toHaveAttribute("data-tone", "err");
  await expect(verdictRow(page)).toHaveAttribute("data-tone", "err");

  // Editing the answer retires its verdict row; an instance edit retires the verdict.
  await certificateBox(page).fill(ANSWER);
  await expect(verdictRow(page)).toHaveCount(0);
  // #303: typed back, the answer last checked has its verdict again, so Check is done: Checked.
  const calls = verifyCalls.length;
  await certificateBox(page).fill(WRONG);
  await expect(verdictRow(page)).toBeVisible();
  await expect(checkButton(page)).toHaveText("Checked");
  await expect(checkButton(page)).toHaveAttribute("aria-disabled", "true");
  expect(verifyCalls).toHaveLength(calls);
  await openPanel(page, "instance", { expect });
  await page.locator("#workbench-instance-full-instance").fill("(x1 | x2 | !x3)");
  await expect(verdict(page)).toHaveCount(0);
  await expect(verdictRow(page)).toHaveCount(0);
});

test("Check it in Verify opens the Verify tab with the run's answer and checks it in one click", async ({
  page,
}) => {
  const verifyCalls = await answerCompute(page);
  await gotoProblemDetail(page, PROBLEM, { expect });
  const solverName = ((await page.locator("#workbench-solver-value").textContent()) ?? "").trim();

  await page.locator("#workbench-run").click();
  await expect(page.locator("#workbench-showing")).toHaveText(
    `${PROBLEM}, solved by ${solverName}`,
  );
  await openPanel(page, "result", { expect });
  await expect(page.locator("#workbench-result-answer")).toHaveText(ANSWER);

  await page.locator("#workbench-result-verify-answer").click();
  await expect(page.locator("#workbench-mode-verify")).toHaveAttribute("aria-pressed", "true");
  await expect(certificateBox(page)).toHaveValue(ANSWER);
  await expect(verdictRow(page)).toHaveAttribute("data-tone", "ok");
  expect(verifyCalls).toHaveLength(1);
  expect(verifyCalls[0].certificate).toBe(ANSWER);
  // A valid certificate after a Run gets the verdict only: the picture already shows a
  // correct answer.
  await expect(overlayButton(page)).toHaveCount(0);
  await expect(page.locator("#workbench-showing")).toHaveText(
    `${PROBLEM}, solved by ${solverName}`,
  );
  // The answer is in the box already, so there is no Use the solver's answer until it changes.
  await expect(page.locator("#workbench-verify-use-answer")).toHaveCount(0);
  await certificateBox(page).fill(WRONG);
  await page.locator("#workbench-verify-use-answer").click();
  await expect(certificateBox(page)).toHaveValue(ANSWER);
  await expect(verdictRow(page)).toHaveAttribute("data-tone", "ok");
});

test("Check keeps the solved picture and its current step, and a new Run retires the verdict", async ({
  page,
}) => {
  await answerCompute(page);
  // A second Run needs a randomized solver: with the Seed box blank its Run stays enabled, while
  // a solver that isn't randomized reads Solved until something changes. #359: 3SAT opens on
  // its declared 3SAT Backtracking, which isn't, so the link asks for PPZ.
  await gotoProblemDetail(page, PROBLEM, { expect, solver: "PPZ Algorithm" });
  const solverName = ((await page.locator("#workbench-solver-value").textContent()) ?? "").trim();
  expect(solverName).toBe("PPZ Algorithm");

  await page.locator("#workbench-run").click();
  const position = page.locator("#workbench-steps-position");
  // A run opens on its last step, the finished result.
  await expect(position).toContainText("Step 3 of 3");
  await page.locator("#workbench-steps-previous").click();
  await expect(position).toContainText("Step 2 of 3");

  await openPanel(page, "verify", { expect });
  await check(page, WRONG);
  await expect(verdictRow(page)).toHaveAttribute("data-tone", "err");
  // The solved picture is untouched: same Showing text, same step, still a run picture.
  await expect(page.locator("#workbench-showing")).toHaveText(
    `${PROBLEM}, solved by ${solverName}`,
  );
  await expect(position).toContainText("Step 2 of 3");
  await expect(page.locator("#workbench-source-picture")).toHaveAttribute(
    "data-picture-kind",
    "frame",
  );

  // A new Run retires the verdict.
  await page.locator("#workbench-mode-solve").click();
  await page.locator("#workbench-run").click();
  await expect(position).toContainText("Step 3 of 3");
  await page.locator("#workbench-mode-verify").click();
  await expect(verdictRow(page)).toHaveCount(0);
});

test("after a Run, no certificate offers Show where it fails until Redux can draw one", async ({
  page,
}) => {
  await answerCompute(page);
  await gotoProblemDetail(page, PROBLEM, { expect });

  await page.locator("#workbench-run").click();
  await expect(page.locator("#workbench-steps-position")).toContainText("Step 3 of 3");
  await openPanel(page, "verify", { expect });

  // An invalid certificate gets its verdict; with no way to draw it, no button is offered.
  await check(page, WRONG);
  await expect(verdictRow(page)).toHaveAttribute("data-tone", "err");
  await expect(overlayButton(page)).toHaveCount(0);
  await expect(page.locator("#workbench-verdict-overlay-reason")).toHaveCount(0);

  // Nor for a valid one.
  await check(page, ANSWER);
  await expect(verdictRow(page)).toHaveAttribute("data-tone", "ok");
  await expect(overlayButton(page)).toHaveCount(0);
});

test("a certificate Redux cannot read shows only its error under the box", async ({ page }) => {
  // The 400 below is the behaviour under test, not a silent failure.
  page.allowNetworkFailures();
  await answerCompute(page);
  await gotoProblemDetail(page, PROBLEM, { expect });
  await openPanel(page, "verify", { expect });

  await check(page, UNREADABLE);
  const error = page.locator("#workbench-verify-certificate-error");
  await expect(error).toContainText("Redux could not read this certificate.");
  await expect(error).toContainText("x1 has no True or False value.");
  await expect(certificateBox(page)).toHaveAttribute("aria-invalid", "true");
  await expect(certificateBox(page)).toHaveAttribute(
    "aria-describedby",
    "workbench-verify-certificate-error workbench-verify-certificate-hint",
  );
  // Nothing else: no verdict on the picture, no row, no second copy of the error.
  await expect(verdict(page)).toHaveCount(0);
  await expect(verdictRow(page)).toHaveCount(0);
  await expect(page.locator("#workbench-verify-check-failure")).toHaveCount(0);
  await expect(page.locator("#workbench-showing")).toHaveText(NOT_RUN);

  // A readable certificate clears it.
  await check(page, ANSWER);
  await expect(error).toHaveCount(0);
  await expect(verdictRow(page)).toBeVisible();
});

test("Reduce's Verify stage opens once Reduce and Solve are done, and checks both answers prefilled from Solve", async ({
  page,
}) => {
  const verifyCalls = await answerCompute(page);
  await gotoProblemDetail(page, PROBLEM, { expect });

  await page.locator("#workbench-mode-reduce").click();
  const target = ((await page.locator("#workbench-target-value").textContent()) ?? "").trim();
  await openPanel(page, "result", { expect });
  await expect(page.locator("#workbench-result-rows-reduce-next")).toBeVisible();

  // The checks are Reduce -> Solve -> Verify's last stage, locked with no boxes until the
  // target is built and solved.
  const verifyStage = page.locator("#workbench-stage-verify");
  await expect(verifyStage).toBeDisabled();
  await expect(page.locator("#workbench-verify-target")).toHaveCount(0);
  await page.locator("#workbench-run").click();
  await expect(page.locator("#workbench-target-picture")).toHaveAttribute(
    "data-picture-kind",
    "frame",
  );
  await expect(page.locator("#workbench-stage-solve")).toHaveAttribute("aria-current", "step");
  await expect(verifyStage).toBeDisabled();
  await expect(page.locator("#workbench-result-target-instance")).toHaveText(TARGET_INSTANCE);
  await page.locator("#workbench-run").click();
  await expect(verifyStage).toHaveAttribute("aria-current", "step");

  // Two checks, each with its Verifier menu, its answer prefilled from Solve, and Check.
  const targetBox = page.locator("#workbench-verify-target-certificate");
  const sourceBox = page.locator("#workbench-verify-source-certificate");
  await expect(page.locator("#workbench-verify-target-verifier-button")).toBeVisible();
  await expect(page.locator("#workbench-verify-source-verifier-button")).toBeVisible();
  await expect(page.locator('label[for="workbench-verify-target-certificate"]')).toHaveText(
    `${target} answer`,
  );
  await expect(targetBox).toHaveValue(ANSWER);
  await expect(sourceBox).toHaveValue(MAPPED);
  await expect(page.locator("#workbench-run")).toHaveText("Check both");
  await expect(page.locator("#workbench-result-rows-verify-next")).toBeVisible();

  // The target's Check uses the target's verifier and the built instance.
  await targetBox.fill(WRONG);
  await page.locator("#workbench-verify-target-check").click();
  const targetRow = page.locator("#workbench-result-rows-verify-target");
  await expect(targetRow).toHaveAttribute("data-tone", "err");
  await expect(targetRow).toHaveAttribute("data-stage", "verify");
  const targetCall = verifyCalls.at(-1);
  expect(targetCall.problemInstance).toBe(TARGET_INSTANCE);
  expect(targetCall.certificate).toBe(WRONG);
  // The reduced picture stays, with no overlay button: Redux can't draw a certificate yet.
  await expect(page.locator("#workbench-showing")).toContainText(`${PROBLEM} → ${target}`);
  await expect(overlayButton(page)).toHaveCount(0);

  // The mapped-back answer checks with this problem's verifier, against this instance.
  await page.locator("#workbench-verify-source-check").click();
  const sourceRow = page.locator("#workbench-result-rows-verify-source");
  await expect(sourceRow).toHaveAttribute("data-tone", "ok");
  expect(verifyCalls.at(-1).verifier).not.toBe(targetCall.verifier);
  expect(verifyCalls.at(-1).problemInstance).not.toBe(TARGET_INSTANCE);
  expect(verifyCalls.at(-1).certificate).toBe(MAPPED);
  // The checks disagree, and the results say so.
  const agree = page.locator("#workbench-result-rows-verify-agree");
  await expect(agree).toHaveAttribute("data-tone", "warn");
  await expect(agree).toContainText("The checks disagree");

  // Check both checks both again; with the target's answer put back, they agree.
  await targetBox.fill(ANSWER);
  await expect(targetRow).toHaveCount(0);
  await page.locator("#workbench-run").click();
  await expect(targetRow).toHaveAttribute("data-tone", "ok");
  await expect(sourceRow).toHaveAttribute("data-tone", "ok");
  await expect(agree).toHaveAttribute("data-tone", "ok");
  await expect(agree).toContainText("Both checks pass");
  await expect(verifyStage).toHaveAttribute("data-stage-state", "done");

  // An instance edit locks Verify again: the stepper goes back to Reduce.
  await openPanel(page, "instance", { expect });
  await page.locator("#workbench-instance-full-instance").fill("(x1 | x2 | !x3)");
  await expect(verifyStage).toBeDisabled();
  await expect(page.locator("#workbench-stage-reduce")).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#workbench-verify-target")).toHaveCount(0);
});

test("Map a solution across fills the target's answer in Reduce's Verify stage, for its Check", async ({
  page,
}) => {
  const verifyCalls = await answerCompute(page);
  const mapCalls = [];
  page.on("request", (request) => {
    // Map across only, not Solve's mapSolutionBack.
    if (MAP_REQUEST.test(request.url()) && !/mapSolutionBack/.test(request.url())) {
      mapCalls.push(new URL(request.url()));
    }
  });
  await gotoProblemDetail(page, PROBLEM, { expect });

  // Reduce (on the older requests) runs the Solve tab's Algorithm first, and Map across uses
  // that same Algorithm, so read its name before switching.
  const solverName = ((await page.locator("#workbench-solver-value").textContent()) ?? "").trim();
  await page.locator("#workbench-mode-reduce").click();
  await page.locator("#workbench-run").click();
  await expect(page.locator("#workbench-stage-solve")).toHaveAttribute("aria-current", "step");
  await page.locator("#workbench-run").click();
  await expect(page.locator("#workbench-stage-verify")).toHaveAttribute("aria-current", "step");

  // Map across has its own section under both checks, closed until opened.
  const mapToggle = page.locator("#workbench-map-toggle");
  await expect(mapToggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#workbench-map-button")).toBeHidden();
  await mapToggle.click();
  await expect(mapToggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#workbench-map-hint")).toHaveText(
    `Uses ${solverName}'s answer from this run. Nothing new runs.`,
  );
  await page.locator("#workbench-verify-target-certificate").fill("");
  await page.locator("#workbench-map-button").click();
  await expect(page.locator("#workbench-verify-target-certificate")).toHaveValue(MAPPED);
  await expect(page.locator("#workbench-map-hint")).toContainText("in this run");
  expect(mapCalls).toHaveLength(1);
  expect(mapCalls[0].searchParams.get("solution")).toBe(ANSWER);

  // Its Check checks the mapped certificate against the target.
  await page.locator("#workbench-verify-target-check").click();
  await expect(page.locator("#workbench-result-rows-verify-target")).toHaveAttribute(
    "data-tone",
    "ok",
  );
  expect(verifyCalls.at(-1).problemInstance).toBe(TARGET_INSTANCE);
  expect(verifyCalls.at(-1).certificate).toBe(MAPPED);

  // Another Algorithm (picked in the Solve tab) has no answer from this run, so mapping
  // solves first.
  let solves = 0;
  page.on("request", (request) => {
    if (SOLVE_REQUEST.test(request.url())) solves += 1;
  });
  await page.locator("#workbench-mode-solve").click();
  await page.locator("#workbench-solver-button").click();
  await page
    .locator("#workbench-solver-listbox")
    .getByRole("option", { selected: false })
    .first()
    .click();
  await page.locator("#workbench-mode-reduce").click();
  await expect(page.locator("#workbench-stage-verify")).toHaveAttribute("aria-current", "step");
  await expect(page.locator("#workbench-map-hint")).toContainText(
    `Solves this ${PROBLEM} instance with`,
  );
  await page.locator("#workbench-map-button").click();
  await expect(page.locator("#workbench-map-hint")).toContainText("solved just now");
  expect(solves).toBe(1);
  expect(mapCalls).toHaveLength(2);
});
