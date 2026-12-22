// lib/reductionSuggestions.js
//
// #384: the problems a contributor may pick under "Add a reduction to…", kept apart from the Reduce
// to dropdown, which lists only reductions that exist. Any other problem may be picked, by one rule:
// when the selected problem is NP-complete or NP-hard, problems in P are left out, since a polynomial
// reduction from a hard problem to one in P would prove P = NP. A reduction the other way (from a P
// problem to an NP-complete one) is allowed: it exists for every such pair and proves nothing about
// hardness, but it is not false. (Chosen Dec 21 2026 over Redux_GUI#46's reversed rule.)
//
// Classes are the option keys of lib/../data/problemTags.js (problemInfoTags): "p", "npComplete", ...

import { REDUX_API_BASE_URL } from "./redux/index.js";

const HARD = new Set(["npComplete", "npHard"]);
const POLYNOMIAL = "p";

/** Whether a problem's complexity classes mark it NP-complete or NP-hard. */
export function isHard(classes) {
  return (classes ?? []).some((c) => HARD.has(c));
}

/** Whether a problem's complexity classes put it in P (and not also in a hard class). */
export function isPolynomial(classes) {
  return (classes ?? []).includes(POLYNOMIAL) && !isHard(classes);
}

/**
 * The problems a contributor may write a new reduction to from `source`.
 * @param {{key: string, complexityClass?: string[]}} source The selected problem.
 * @param {{key: string, name: string, complexityClass?: string[]}[]} problems Every problem.
 * @param {Set<string>} [existingTargets] Names of the problems `source` already reduces to (they
 *   stay pickable: a second reduction with another technique is welcome), marked `existing`.
 * @returns {{options: {key: string, name: string, existing: boolean}[], hiddenCount: number}}
 *   The pickable problems by name, and how many the rule left out.
 */
export function reductionSuggestions(source, problems, existingTargets = new Set()) {
  const hard = isHard(source.complexityClass);
  let hiddenCount = 0;
  const options = [];
  for (const problem of problems) {
    if (problem.key === source.key) continue;
    if (hard && isPolynomial(problem.complexityClass)) {
      hiddenCount += 1;
      continue;
    }
    options.push({
      key: problem.key,
      name: problem.name,
      existing: existingTargets.has(problem.name),
    });
  }
  options.sort((a, b) => a.name.localeCompare(b.name));
  return { options, hiddenCount };
}

/**
 * The address of Redux's starter file for a new reduction (a zip with one class to fill in), through
 * this app's proxy (pages/api/redux/[...path].js allows ProblemTemplate/reduction).
 * @param {string} fromKey The selected problem's key, e.g. "SAT3".
 * @param {string} toKey The target's key, e.g. "CLIQUE".
 * @param {string} reductionName What the contributor calls it, e.g. "3SAT to Clique".
 */
export function reductionTemplateUrl(fromKey, toKey, reductionName) {
  const query = new URLSearchParams({
    problemFrom: fromKey,
    problemTo: toKey,
    reductionName: reductionName.trim() || `${fromKey} to ${toKey}`,
  });
  return `${REDUX_API_BASE_URL}ProblemTemplate/reduction?${query}`;
}

/** The guide to writing a reduction, in Redux's repository. */
export const ADDING_A_REDUCTION_GUIDE =
  "https://github.com/ReduxISU/Redux/blob/CSharpAPI/Documentation/guides/adding-a-reduction.md";
