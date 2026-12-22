// lib/showingLine.js
//
// The text of the problem page's Showing line (components/workbench/VisualizationPane.js), the
// line above the picture that says what it is of. #386: it names the problem and the solver that
// solved it ("3SAT, solved by 3SAT Backtracking"), so a visitor knows the picture is this problem
// as solved by that algorithm, and never names a solver that did not draw what is on screen.
//
// The line's own label already says "Showing", so no text here starts with it.
//
// The solver named for a finished run is the one the result came from, not the dropdown: when the
// dropdown changes after a run, the picture still shows the solver that ran (until the run is
// stale and the line falls back to the unsolved instance).

export const ARROW = "→";

/**
 * @param {{
 *   mode: "solve"|"reduce",
 *   problemName: string,
 *   instanceError?: boolean,
 *   hasPicture: boolean,
 *   chain?: {title: string, running: boolean, current: boolean, solved: boolean, solverName?: string}|null,
 *   solve: {running: boolean, current: boolean, solverName?: string, selectedSolverName?: string,
 *           pictureRunning: boolean, showingRunPicture: boolean, pictureSolverName?: string},
 *   reduce: {running: boolean, current: boolean, targetName?: string, reductionName?: string,
 *            selectedTarget?: string, targetSolveRunning: boolean, targetSolveCurrent: boolean,
 *            targetSolverName?: string, selectedTargetSolverName?: string},
 * }} state Everything the line depends on, already worked out by the Workbench.
 * @returns {string}
 */
export function showingText(state) {
  const { mode, problemName, chain, solve, reduce } = state;
  const notRun = `${problemName}, not solved yet: the instance before any solver runs`;
  const solving = `${problemName}, solving with ${solve.selectedSolverName ?? "the solver"}…`;
  let text;
  let isNotRun = false;

  if (mode === "reduce" && chain?.running) {
    text = `Running the chain ${chain.title}.`;
  } else if (mode === "reduce" && chain?.current && !chain.solved) {
    text = `${chain.title}, built`;
  } else if (mode === "reduce" && chain?.current) {
    text = `${chain.title}${chain.solverName ? `, solved by ${chain.solverName}` : ""}`;
  } else if (!state.hasPicture && !reduce.running && !(mode === "reduce" && reduce.current)) {
    // Nothing to draw: say what ran, without claiming a picture.
    if (solve.running) text = solving;
    else if (mode === "solve" && solve.current)
      text = `${problemName}, solved by ${solve.solverName}`;
    else {
      text = `${problemName}, not solved yet`;
      isNotRun = true;
    }
  } else if (mode === "solve") {
    if (solve.running || solve.pictureRunning) text = solving;
    else if (solve.showingRunPicture) text = `${problemName}, solved by ${solve.pictureSolverName}`;
    else if (solve.current)
      text = `${problemName} before solving; ${solve.solverName}'s answer is in the results`;
    else {
      text = notRun;
      isNotRun = true;
    }
  } else if (reduce.running) {
    text = `Running the reduction to ${reduce.selectedTarget ?? "the target"}.`;
  } else if (reduce.current) {
    text = `${problemName} ${ARROW} ${reduce.targetName} (${reduce.reductionName})`;
    // #303 stage 2: only once the Solve step has solved the target.
    if (reduce.targetSolveRunning) text += `, solving with ${reduce.selectedTargetSolverName}`;
    else if (reduce.targetSolveCurrent) text += `, solved by ${reduce.targetSolverName}`;
  } else {
    text = notRun;
    isNotRun = true;
  }

  if (state.instanceError) {
    // Nothing can be drawn from an unreadable instance, so don't claim a default picture.
    return `The instance has errors. ${isNotRun ? "Not run yet." : text}`;
  }
  return text;
}
