// showingText: the Showing line names the problem and the solver that solved it (#386).
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { showingText } from "../../lib/showingLine.js";

const idle = {
  mode: "solve",
  problemName: "3SAT",
  instanceError: false,
  hasPicture: true,
  chain: null,
  solve: {
    running: false,
    current: false,
    solverName: undefined,
    selectedSolverName: "3SAT Backtracking",
    pictureRunning: false,
    showingRunPicture: false,
    pictureSolverName: undefined,
  },
  reduce: {
    running: false,
    current: false,
    selectedTarget: "CLIQUE",
    targetSolveRunning: false,
    targetSolveCurrent: false,
  },
};
const withSolve = (solve, rest = {}) => ({ ...idle, ...rest, solve: { ...idle.solve, ...solve } });
const withReduce = (reduce) => ({ ...idle, mode: "reduce", reduce: { ...idle.reduce, ...reduce } });

describe("showingText in Solve", () => {
  test("before a run it names the problem and says it is not solved yet", () => {
    assert.equal(showingText(idle), "3SAT, not solved yet: the instance before any solver runs");
  });

  test("a run's picture names the problem and the solver that solved it", () => {
    const text = showingText(
      withSolve({
        current: true,
        solverName: "3SAT Backtracking",
        showingRunPicture: true,
        pictureSolverName: "3SAT Backtracking",
      }),
    );
    assert.equal(text, "3SAT, solved by 3SAT Backtracking");
  });

  test("the solver named is the one that ran, not the dropdown's", () => {
    const text = showingText(
      withSolve({
        current: true,
        solverName: "WalkSAT",
        selectedSolverName: "3SAT Backtracking",
        showingRunPicture: true,
        pictureSolverName: "WalkSAT",
      }),
    );
    assert.equal(text, "3SAT, solved by WalkSAT");
  });

  test("solved but drawn before solving, it says the picture is the unsolved instance", () => {
    const text = showingText(withSolve({ current: true, solverName: "3SAT Backtracking" }));
    assert.equal(text, "3SAT before solving; 3SAT Backtracking's answer is in the results");
  });

  test("while running it names the solver at work", () => {
    assert.equal(
      showingText(withSolve({ running: true })),
      "3SAT, solving with 3SAT Backtracking…",
    );
    assert.equal(
      showingText(withSolve({ pictureRunning: true })),
      "3SAT, solving with 3SAT Backtracking…",
    );
  });

  test("no text starts with Showing, which the line's label already says", () => {
    for (const state of [
      idle,
      withSolve({ current: true, solverName: "X" }),
      withSolve({ running: true }),
    ])
      assert.doesNotMatch(showingText(state), /^Showing/);
  });

  test("with no picture to draw it still says what ran", () => {
    assert.equal(showingText({ ...idle, hasPicture: false }), "3SAT, not solved yet");
    assert.equal(
      showingText(
        withSolve({ current: true, solverName: "3SAT Backtracking" }, { hasPicture: false }),
      ),
      "3SAT, solved by 3SAT Backtracking",
    );
  });

  test("an unreadable instance says so and claims no picture", () => {
    assert.equal(
      showingText({ ...idle, instanceError: true }),
      "The instance has errors. Not run yet.",
    );
    assert.equal(
      showingText(withSolve({ running: true }, { instanceError: true })),
      "The instance has errors. 3SAT, solving with 3SAT Backtracking…",
    );
  });
});

describe("showingText in Reduce", () => {
  test("a built reduction names both problems and the reduction", () => {
    const text = showingText(
      withReduce({ current: true, targetName: "CLIQUE", reductionName: "Sipser" }),
    );
    assert.equal(text, "3SAT → CLIQUE (Sipser)");
  });

  test("once the target is solved it names the solver", () => {
    const text = showingText(
      withReduce({
        current: true,
        targetName: "CLIQUE",
        reductionName: "Sipser",
        targetSolveCurrent: true,
        targetSolverName: "Clique Brute Force",
      }),
    );
    assert.equal(text, "3SAT → CLIQUE (Sipser), solved by Clique Brute Force");
  });

  test("a chain names its solver once solved", () => {
    const chain = {
      title: "A → B → C",
      running: false,
      current: true,
      solved: true,
      solverName: "C Solver",
    };
    assert.equal(showingText({ ...idle, mode: "reduce", chain }), "A → B → C, solved by C Solver");
    assert.equal(
      showingText({ ...idle, mode: "reduce", chain: { ...chain, solved: false } }),
      "A → B → C, built",
    );
  });

  test("while reducing it names the target", () => {
    assert.equal(showingText(withReduce({ running: true })), "Running the reduction to CLIQUE.");
  });
});
