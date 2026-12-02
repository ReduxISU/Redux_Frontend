// hooks/useCatalogIndex.js
//
// T23 (issue #32). Fetches the whole catalog from the real Redux backend and
// turns it into the tag data every catalog component reads — same role
// Redux_GUI's useProblemIndex.js plays there, adapted to this project's
// 8-facet taxonomy and its real+overlay merge seam (mergeSupplementalTags.js,
// T22/#31).
//
// -----------------------------------------------------------------------
// Shape contract (read data/fixtures.js's header before changing either side)
// -----------------------------------------------------------------------
// Returns `{ index, completeness, loading, error }`. `index` is a
// `Map<problemName, tags>` where `tags` matches data/fixtures.js's
// `FixtureProblem.tags` shape exactly, key for key: every facet key from
// data/taxonomy.js's TAXONOMY array, valued as an array of option keys (or,
// for computationalModel only, a single option-key string — the one facet
// that's genuinely single-valued per problem). A value with no known real or
// overlay value is omitted from its array rather than appearing as a bare
// "Unclassified" entry, matching fixtures.js's own convention and this
// issue's done-when. visualizationType is the one exception: its
// "unclassified" is a real option (a visualization whose picture type this
// frontend has no label for), shown because that visualization still draws.
//
// `completeness` is a same-keyed `Map<problemName, {hasSolver,
// hasVisualization, hasVerifier}>` — added by T25 (#34) so Home's cards can
// drive components/StatusIcon.js's isProblemComplete() rule from real
// declared-item presence, since `tags` alone can't: a solver with a backend
// type this hook doesn't map to a taxonomy option is still a declared item
// for completeness purposes even though it contributes nothing to `tags`.
// (A visualization now always contributes a chip when it counts, see
// buildCompleteness.) Deliberately a second Map rather than extra keys on
// `tags` itself, so the shape contract above stays exact.
//
// The Map is keyed by the real backend's human-readable `problemName`
// (e.g. "Clique", "3SAT", "Deutsch Jozsa"), NOT the raw class/reflection
// code Navigation/Batch/allProblems itself returns (e.g. "CLIQUE", "SAT3").
// This deliberately diverges from Redux_GUI's useProblemIndex.js, which
// keys by the raw code — done here because data/supplementalTags.js's
// SUPPLEMENTAL_TAGS overlay and data/fixtures.js's sample entries are both
// keyed by the same display name (confirmed by querying the live production
// backend directly: all 49 of Navigation/Batch/allProblems's codes' `info[
// code].problemName` values match SUPPLEMENTAL_TAGS's key list exactly), so
// keying this Map the same way lets mergeSupplementalTags(problemName, ...)
// be called with no separate name-translation step.
//
// -----------------------------------------------------------------------
// Where each facet's value actually comes from
// -----------------------------------------------------------------------
// problemType, computationalModel, complexityClass — resolved by
// mergeSupplementalTags() (T22/#31), through mergeProblemInfoTags(): prefers
// a real backend value, falls back to the data/supplementalTags.js overlay,
// falls back to Unclassified. complexityClass always has a real backend
// value; problemType does once the backend sends `problemTypes`
// (ReduxISU/Redux#946, every tag in the list, #299); computationalModel has
// no backend field yet.
//
// problemVariant — #299: the Decision / Optimization keys from the problem's
// own `problemVariants` list (#946), through the same mergeProblemInfoTags().
// Empty on a backend from before #946, which has no such field.
//
// solverType, solverComplexity — aggregated across every solver the problem
// declares (Navigation/Batch/allSolvers), reading each solver's own
// Navigation/Batch/allInfo entry: `solverTypes` keyed from the backend's own
// names (backendOptionKeys, the sidebar's keys too), `complexityBucket`
// through SOLVER_COMPLEXITY_MAP. #299: every entry of a solver's
// `solverTypes` list counts (data/tagList.js), so a Greedy + Approximation
// solver tags its problem with both.
//
// visualizationType — aggregated across every visualization the problem
// declares (Navigation/Batch/allVisualizations), as picture types:
// data/taxonomy.js's derivePictureTypeOption() reads each visualization's
// own `pictureType` (Navigation/Batch/allInfo, ReduxISU/Redux#841, the same
// field hooks/useProblemDetail.js and lib/pictureRequest.js read), falls
// back to its legacy `visualizationType` (allVisualizationTypes, else
// allInfo) when it has none, and tags a type it doesn't know "unclassified".
// This replaces the hand-written SUPPLEMENTAL_VISUAL_STYLE overlay the #6
// decision (TAXONOMY_REFERENCE.md §9) put here: frozen on 2026-09-02, it had
// no entry for any visualization added since and none of its 12 labels fit
// the SAT, set or table pictures, so those cards said "No visualizations"
// beside a green complete check for a page that drew them fine.
// buildCompleteness reads the same option, so the chips and the check agree.
//
// reductionCost, reductionType — aggregated across every reduction edge
// touching the problem (Navigation/Reductions), in either direction: a
// reduction the problem has TO another problem and one FROM another problem
// both count toward its own tags (matches fixtures.js's own 3-SAT entry,
// which unions its reduces-to and reduces-from costs/types the same way).
// reductionCost reads each edge's `cost` field through REDUCTION_COST_MAP.
//
// reductionType is written against the shape the live API is expected to
// have once ReduxISU/Redux#396 merges (ARCHITECTURE.md's 2026-09-01 note:
// "T23's backend-value translation step should be written against the
// post-#396 shape... there is no reason to write it against a shape already
// known to be temporary") — it reads `edge.reductionType` through
// REDUCTION_TYPE_MAP (#299: every entry of the edge's `reductionTypes` list,
// via data/tagList.js). Flagged prominently: queried the live production
// Navigation/Reductions endpoint directly while building this hook, and its
// edges do not yet carry a reductionType field at all (only className,
// endpoint, inputType, outputType, fromComplexity, toComplexity, cost) —
// matching this repo's own lib/redux/index.js JSDoc for that endpoint, and
// consistent with #396 still being unmerged. Nor is there a ported
// single-item endpoint (requestReductionInfo) that carries it — T21 (#30)
// deliberately left every non-batch request helper out, and Redux_GUI's own
// reductionType value comes from exactly that non-batch endpoint, not from
// the batch reduction graph. So reductionType legitimately comes back empty
// for every problem today; the read is still written defensively (reads the
// field if present) so nothing here needs to change the day the batch
// endpoint actually grows it. See this task's handback summary.

import { useEffect, useState } from "react";
import { mergeProblemInfoTags } from "../data/mergeSupplementalTags";
import { tagList } from "../data/tagList";
import {
  backendOptionKeys,
  derivePictureTypeOption,
  REDUCTION_COST_MAP,
  REDUCTION_TYPE_MAP,
  SOLVER_COMPLEXITY_MAP,
} from "../data/taxonomy";
import { problemDisplayName } from "../lib/problemNames";
import {
  requestAllInfo,
  requestAllProblems,
  requestAllSolvers,
  requestAllVerifiers,
  requestAllVisualizations,
  requestAllVisualizationTypes,
  requestReductionGraph,
} from "../lib/redux";

/**
 * Re-keys the raw reduction graph's `{ [fromCode]: { [toCode]: edge[] } }`
 * adjacency map (keyed by the raw class/reflection code, despite
 * lib/redux/index.js's JSDoc calling the keys "problemName" -- confirmed
 * against Redux's Nav_Reductions.cs the same way this file's own header
 * already documents for the other batch endpoints) to the display names
 * `hooks/useCatalogFilters.js`'s reachability traversal and the Home page's
 * problem picker both need, since useCatalogIndex's own `index` Map (and
 * everything downstream of it) is keyed by display name, not code.
 *
 * T59 (#134). Edge arrays are concatenated rather than overwritten on a
 * from/to pair that appears more than once after re-keying, which does not
 * happen with today's real names but keeps this correct if it ever did.
 *
 * @param {Object} reductionGraph Raw `requestReductionGraph` result.
 * @param {Map<string, string>} codeToName Problem code -> display name.
 * @returns {Object} `{ [fromName]: { [toName]: edge[] } }`.
 */
function buildReductionGraphByName(reductionGraph, codeToName) {
  const graphByName = {};
  for (const [fromCode, toMap] of Object.entries(reductionGraph)) {
    const fromName = codeToName.get(fromCode) ?? fromCode;
    const toByName = graphByName[fromName] ?? (graphByName[fromName] = {});
    for (const [toCode, edges] of Object.entries(toMap)) {
      const toName = codeToName.get(toCode) ?? toCode;
      toByName[toName] = (toByName[toName] ?? []).concat(edges);
    }
  }
  return graphByName;
}

/**
 * Flattens the reduction graph's `{ from: { to: [edge] } }` adjacency map
 * into `Map<problemCode, edge[]>`, one entry per problem covering both
 * directions it appears in (as the FROM problem and as the TO problem).
 * @param {Object} reductionGraph Raw `requestReductionGraph` result.
 * @returns {Map<string, Object[]>}
 */
function indexReductionEdgesByProblem(reductionGraph) {
  const edgesByProblem = new Map();

  const addEdge = (problemCode, edge) => {
    if (!edgesByProblem.has(problemCode)) edgesByProblem.set(problemCode, []);
    edgesByProblem.get(problemCode).push(edge);
  };

  for (const [fromProblem, toMap] of Object.entries(reductionGraph)) {
    for (const [toProblem, edges] of Object.entries(toMap)) {
      for (const edge of edges) {
        addEdge(fromProblem, edge);
        addEdge(toProblem, edge);
      }
    }
  }

  return edgesByProblem;
}

/**
 * Builds one problem's full tags object (see file header for the shape
 * contract and per-field sourcing).
 * @param {string} problemCode Raw class/reflection code (e.g. "CLIQUE").
 * @param {Object} info Full `requestAllInfo` result.
 * @param {Object} solversByProblem Full `requestAllSolvers` result.
 * @param {Object} visualizationsByProblem Full `requestAllVisualizations` result.
 * @param {Object} visualizationTypesByClassName Full `requestAllVisualizationTypes` result.
 * @param {Map<string, Object[]>} reductionEdgesByProblem From `indexReductionEdgesByProblem`.
 * @returns {{problemName: string, tags: Object}}
 */
function buildProblemTags(
  problemCode,
  info,
  solversByProblem,
  visualizationsByProblem,
  visualizationTypesByClassName,
  reductionEdgesByProblem,
) {
  const problemInfo = info[problemCode] ?? {};
  const problemName = problemDisplayName(info, problemCode);

  const { problemType, problemVariant, computationalModel, complexityClass } = mergeProblemInfoTags(
    problemName,
    problemInfo,
  );

  // #299: every solver type a solver lists counts toward the problem's tags,
  // not just its first (data/tagList.js).
  const solverType = new Set();
  const solverComplexity = new Set();
  for (const solverClassName of solversByProblem[problemCode] ?? []) {
    const solverInfo = info[solverClassName];
    // Keyed from the backend's own names, the same way the sidebar keys
    // Navigation/SolverTypes' members, so every count finds its option.
    for (const typeKey of backendOptionKeys(
      "solverType",
      tagList(solverInfo, "solverTypes", "solverType"),
    )) {
      solverType.add(typeKey);
    }
    const mappedComplexity = SOLVER_COMPLEXITY_MAP[solverInfo?.complexityBucket];
    if (mappedComplexity) solverComplexity.add(mappedComplexity);
  }

  const visualizationType = new Set();
  for (const visualizationClassName of visualizationsByProblem[problemCode] ?? []) {
    const pictureType = visualizationPictureType(
      visualizationClassName,
      info,
      visualizationTypesByClassName,
    );
    if (pictureType) visualizationType.add(pictureType);
  }

  const reductionCost = new Set();
  const reductionType = new Set();
  for (const edge of reductionEdgesByProblem.get(problemCode) ?? []) {
    const mappedCost = REDUCTION_COST_MAP[edge.cost];
    if (mappedCost) reductionCost.add(mappedCost);
    for (const typeName of tagList(edge, "reductionTypes", "reductionType")) {
      const mappedType = REDUCTION_TYPE_MAP[typeName];
      if (mappedType) reductionType.add(mappedType);
    }
  }

  return {
    problemName,
    tags: {
      problemType,
      problemVariant,
      computationalModel,
      complexityClass,
      solverType: Array.from(solverType),
      solverComplexity: Array.from(solverComplexity),
      reductionType: Array.from(reductionType),
      reductionCost: Array.from(reductionCost),
      visualizationType: Array.from(visualizationType),
    },
  };
}

/**
 * One visualization's Visualization Type option key (data/taxonomy.js's
 * derivePictureTypeOption), or `null` when the backend says nothing draws it
 * (a legacy `visualizationType` of "Unimplemented"). The legacy type is read
 * the way hooks/useProblemDetail.js reads it: allVisualizationTypes first,
 * then the class's own allInfo entry, since T40 found some deployments
 * without the batch endpoint.
 * @param {string} className
 * @param {Object} info Full `requestAllInfo` result.
 * @param {Object} visualizationTypesByClassName Full `requestAllVisualizationTypes` result.
 * @returns {string|null}
 */
function visualizationPictureType(className, info, visualizationTypesByClassName) {
  const visualizationInfo = info[className] ?? {};
  return derivePictureTypeOption(
    visualizationInfo.pictureType,
    visualizationTypesByClassName[className] ?? visualizationInfo.visualizationType,
  );
}

/**
 * Presence-only signal for StatusIcon's isProblemComplete() rule (at least
 * one declared solver, visualization and verifier) — deliberately raw
 * declared-item counts, not the tags object above, with one exception: a
 * declared visualization only counts if it can actually render something.
 * Checked directly (2026-09-15) after Convex Hull's card showed a green
 * "fully catalogued" check despite having no real visualization — its one
 * declared class, ConvexHullVisualization, was then backend-confirmed
 * "Unimplemented", so `hasVisualization` was true on nothing but a
 * registered-but-empty class name. A visualization counts exactly when it
 * gets a Visualization Type chip (visualizationPictureType above), so a card
 * can never show the complete check beside "No visualizations". A solver whose backend-reported type is
 * only "Unclassified" is still a declared solver for completeness
 * purposes even though it contributes nothing to `tags` — solvers have no
 * backend-declared "this does nothing" value the way visualizations do, so
 * that part of the original rule still holds.
 * @returns {{hasSolver: boolean, hasVisualization: boolean, hasVerifier: boolean}}
 */
function buildCompleteness(
  problemCode,
  info,
  solversByProblem,
  visualizationsByProblem,
  visualizationTypesByClassName,
  verifiersByProblem,
) {
  return {
    hasSolver: (solversByProblem[problemCode]?.length ?? 0) > 0,
    hasVisualization: (visualizationsByProblem[problemCode] ?? []).some(
      (className) =>
        visualizationPictureType(className, info, visualizationTypesByClassName) !== null,
    ),
    hasVerifier: (verifiersByProblem[problemCode]?.length ?? 0) > 0,
  };
}

/**
 * Fetches the whole catalog and builds `Map<problemName, tags>` — see file
 * header for the exact shape contract this must satisfy against
 * data/fixtures.js.
 *
 * Calls each batch endpoint exactly once per mount (lib/redux/index.js's
 * own in-memory cache also collapses any incidental repeat call, e.g. React
 * StrictMode's double-invoke, into a single network request). No backend
 * reachable -> the batch calls reject -> `error` is set and `index` stays
 * the empty Map it started as, never a crash (#5).
 *
 * @param {string} url Base API URL, e.g. `/api/redux/`.
 * @returns {{
 *   index: Map<string, Object>,
 *   completeness: Map<string, {hasSolver: boolean, hasVisualization: boolean, hasVerifier: boolean}>,
 *   reductionGraphByName: Object,
 *   codeToName: Map<string, string>,
 *   loading: boolean,
 *   error: Error|null,
 * }}
 *   `reductionGraphByName` (T59/#134) is the reduction graph re-keyed by
 *   display name (see `buildReductionGraphByName` above) -- what
 *   `useCatalogFilters`'s reachability filter traverses, since everything
 *   else this hook returns is already keyed by display name.
 *   `codeToName` is the same problem code -> display name map used to build
 *   `reductionGraphByName`, exposed so a caller that must call a backend
 *   endpoint keyed by raw code directly (e.g. `Navigation/Reductions/path`,
 *   via `ReductionPathFinder.js`) can translate a display name the user
 *   picked back to the code the backend expects, and translate the result
 *   back to display names for rendering.
 */
export function useCatalogIndex(url) {
  const [index, setIndex] = useState(new Map());
  const [completeness, setCompleteness] = useState(new Map());
  const [reductionGraphByName, setReductionGraphByName] = useState({});
  const [codeToName, setCodeToName] = useState(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      setLoading(true);
      setError(null);

      try {
        const [
          problemCodes,
          info,
          solversByProblem,
          visualizationsByProblem,
          visualizationTypesByClassName,
          verifiersByProblem,
          reductionGraph,
        ] = await Promise.all([
          requestAllProblems(url),
          requestAllInfo(url),
          requestAllSolvers(url),
          requestAllVisualizations(url),
          requestAllVisualizationTypes(url),
          requestAllVerifiers(url),
          requestReductionGraph(url),
        ]);

        if (cancelled) return;

        const reductionEdgesByProblem = indexReductionEdgesByProblem(reductionGraph ?? {});

        const map = new Map();
        const completenessMap = new Map();
        const codeToName = new Map();
        for (const problemCode of problemCodes ?? []) {
          const { problemName, tags } = buildProblemTags(
            problemCode,
            info ?? {},
            solversByProblem ?? {},
            visualizationsByProblem ?? {},
            visualizationTypesByClassName ?? {},
            reductionEdgesByProblem,
          );
          map.set(problemName, tags);
          completenessMap.set(
            problemName,
            buildCompleteness(
              problemCode,
              info ?? {},
              solversByProblem ?? {},
              visualizationsByProblem ?? {},
              visualizationTypesByClassName ?? {},
              verifiersByProblem ?? {},
            ),
          );
          codeToName.set(problemCode, problemName);
        }

        setIndex(map);
        setCompleteness(completenessMap);
        setReductionGraphByName(buildReductionGraphByName(reductionGraph ?? {}, codeToName));
        setCodeToName(codeToName);
      } catch (caughtError) {
        if (!cancelled) setError(caughtError);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [url]);

  return { index, completeness, reductionGraphByName, codeToName, loading, error };
}
