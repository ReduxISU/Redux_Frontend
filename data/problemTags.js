// data/problemTags.js
//
// #299, #354: one problem's problem-level tags, read straight from its `info` entry
// (Navigation/Batch/allInfo or ProblemProvider/info). The catalog (hooks/useCatalogIndex.js)
// and the problem page (hooks/useProblemDetail.js) both call this, so the two never disagree.
//
// Everything comes from the backend: the quantum complexity classes (EQP, BQP) are the
// problem's own `complexityClass`, like the classical ones. The hand-typed overlay that used to
// fill them in (data/supplementalTags.js) was removed in #354. A problem may declare more than
// one class (ReduxISU/Redux#1109: NP-Hard and APX-Complete, say), so `complexityClasses` is
// read as a list like the others, falling back to the single field on an older backend.

import { tagList } from "./tagList";
import { backendOptionKeys, UNCLASSIFIED } from "./taxonomy";

/**
 * @param {Object} [problemInfo] The problem's `info` entry.
 * @returns {{problemType: string[], problemVariant: string[], complexityClass: string[]}}
 *   Option keys. A problem with no Problem Type or Complexity Class gets ["Unclassified"], so
 *   its card says so; a problem with no variants gets [] (no chip rather than a guess).
 */
export function problemInfoTags(problemInfo = {}) {
  const info = problemInfo ?? {};
  const problemType = backendOptionKeys(tagList(info, "problemTypes", "problemType"));
  const complexityClass = backendOptionKeys(tagList(info, "complexityClasses", "complexityClass"));
  return {
    problemType: problemType.length > 0 ? problemType : [UNCLASSIFIED],
    problemVariant: backendOptionKeys(tagList(info, "problemVariants")),
    complexityClass: complexityClass.length > 0 ? complexityClass : [UNCLASSIFIED],
  };
}
