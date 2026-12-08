// hooks/useCatalogFilters.js
//
// T24 (issue #33). The filtering/counting logic behind the Home page's
// sidebar + search + grid, extracted into a reusable hook so it can run
// against useCatalogIndex()'s real `Map<problemName, tags>` (T23/#32)
// instead of pages/index.js's current inline copy against
// data/fixtures.js's FIXTURE_PROBLEMS array. T25 (#34) is the task that
// actually swaps pages/index.js over to this hook; this file only has to
// produce the same results the inline logic already does, against the
// index-Map shape instead of the fixture-array shape.
//
// Port of Redux_GUI's useProblemFilters.js + facetOptions.js
// (`buildFacetOptions`), extended from that project's 4 facets to this
// project's full 8-facet data/taxonomy.js set — same pattern pages/index.js's
// own header comment already documents:
//
// Filtering: AND across facets, OR within a facet's own selected options,
// search substring-ANDed in on top. Matching is driven by each tag's actual
// runtime shape (Array.isArray), not data/taxonomy.js's `multiValued` flag:
// solverComplexity, reductionType, reductionCost and visualizationType are
// all stored as arrays at the problem level (aggregated across a problem's
// several solver/reduction/visualization instances) despite being
// `multiValued: false`. Keying off `multiValued` instead would silently break
// OR-matching for those four facets. (Computational Model was the one facet
// stored as a bare string; #353 removed it.)
//
// Facet option counts are computed against the FULL index, not the
// currently-filtered results — "how many problems if I add this filter,"
// the same choice pages/index.js's own buildFacetOptions already made (its
// header comment flags that TASKLIST.md's T14 entry doesn't settle this
// either way).
//
// `matchedTags` is exposed as `selected` itself, unchanged: #70's decision
// (recorded on ProblemCatalogCard.js) is that a card on screen already
// matches every active facet selection, so there's no need to compute a
// narrower per-card intersection — every selected option is a "matched tag"
// for every visible card.
//
// This hook does not know about `slug` — useCatalogIndex()'s Map is keyed
// by `problemName` only (T23/#32), so `results` here is `{ name, tags }`
// pairs, not full fixture-shaped problem objects. Reconciling that with
// whatever route/slug metadata the real catalog needs is T25's job, not
// this hook's.
//
// --- T59 (#134): reduction-reachability filter -----------------------------
// Redux_GUI's Browse page has a filter this facet system can't express: pick
// a source problem and narrow the results to only what's reachable from it
// via the reduction graph, either one direct hop or the full transitive
// closure. That is graph traversal, not a facet membership test, so it is
// applied as its own extra predicate in the filter pipeline below rather than
// forced into the facet shape.
//
// reachableOneHop/reachableAnyHops are a direct port of Redux_GUI's
// components/hooks/ProblemFilters/useProblemFilters.js (lines 9-21) —
// unchanged traversal logic, only the graph's shape at the call site differs
// (see useCatalogIndex.js's buildReductionGraphByName: this project passes a
// `{ [fromName]: { [toName]: edge[] } }` map keyed by display name, since
// that's what this hook's `index` and `results` are already keyed by, where
// Redux_GUI's own graph is keyed the same way for its own problem index).
// Both functions only follow the graph's own edge direction (a reduction
// FROM the source problem), matching what Redux_GUI's live filter already
// does — see this task's handback summary for why "to/from" in the issue's
// done-when doesn't change that.

import { useMemo } from "react";
import { facetValues, optionLabel, TAXONOMY } from "../data/taxonomy";

/**
 * Problems directly reachable from `source` via a single reduction edge.
 * @param {Object} graph `{ [fromName]: { [toName]: edge[] } }`.
 * @param {string|null} source
 * @returns {Set<string>|null} `null` when there is no source (no filter).
 */
function reachableOneHop(graph, source) {
  if (!source) return null;
  return new Set(Object.keys(graph?.[source] ?? {}));
}

/**
 * Every problem transitively reachable from `source` via any number of
 * reduction edges, source excluded. A plain BFS over the already-fetched
 * graph, same as Redux_GUI's client-side mirror of the backend's
 * `ReductionGraphData.ReachableFrom`.
 * @param {Object} graph `{ [fromName]: { [toName]: edge[] } }`.
 * @param {string|null} source
 * @returns {Set<string>|null} `null` when there is no source (no filter).
 */
function reachableAnyHops(graph, source) {
  if (!source) return null;
  const visited = new Set([source]);
  const queue = [source];
  while (queue.length > 0) {
    const current = queue.shift();
    for (const next of Object.keys(graph?.[current] ?? {})) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  visited.delete(source);
  return visited;
}

/**
 * @param {*} tagValue An array of option keys. A single option-key string or
 *   a missing value is tolerated too, as a one-element or empty list.
 * @returns {string[]}
 */
function tagValueAsArray(tagValue) {
  if (Array.isArray(tagValue)) {
    return tagValue;
  }
  return tagValue == null ? [] : [tagValue];
}

// A problem matches the free-text search term if it's a substring of the
// problem's own name, OR a substring of any tag it carries -- resolved to
// that tag's display label from the backend's vocabulary (optionLabel,
// data/taxonomy.js), not its raw option key, so typing "NP" matches a
// problem tagged "NP-Complete" the same way a person reading the chip would
// expect. Checked across every facet a problem has a tag for.
//
// #279: the problem's Redux key ("VERTEXCOVER", "SAT3") matches too, so someone who knows a
// problem by its key still finds it, though the card only ever shows the display name.
function matchesSearchTerm(name, tags, query, key, vocabulary) {
  if (!query) {
    return true;
  }
  if (name.toLowerCase().includes(query) || key?.toLowerCase().includes(query)) {
    return true;
  }
  for (const facetKey of Object.keys(tags)) {
    for (const optionKey of tagValueAsArray(tags[facetKey])) {
      if (optionLabel(vocabulary, facetKey, optionKey).toLowerCase().includes(query)) {
        return true;
      }
    }
  }
  return false;
}

// Checking "NP" in the Complexity Class facet is a browsing question ("show
// me everything in NP"), a different question from what one card's own chip
// displays (its single most specific class, the backend's `complexityClass`). NP-Complete and NP-Hard problems no longer carry a
// separate "np" tag value after that display change, so without this, the
// "NP" checkbox would silently stop finding them even though they are (or,
// for NP-Hard, are treated here as) part of what a person checking "NP"
// expects to see. Direct project-owner instruction: NP-Complete and NP-Hard
// both count. Only "np" itself expands — checking "NP-Complete" or
// "NP-Hard" stays an exact match, since those are already the most specific
// label a card can carry, nothing broader should pull extra results in.
const COMPLEXITY_CLASS_NP_FILTER_EXPANSION = new Set(["np", "npComplete", "npHard"]);

function optionSatisfiesSelection(facetKey, optionKey, selectedOptions) {
  if (selectedOptions.has(optionKey)) {
    return true;
  }
  return (
    facetKey === "complexityClass" &&
    selectedOptions.has("np") &&
    COMPLEXITY_CLASS_NP_FILTER_EXPANSION.has(optionKey)
  );
}

// A problem matches a facet's active selection if ANY selected option is
// present in its tag value for that facet — whether that tag value is one
// array (OR across the array) or a single string (plain equality). A facet
// with nothing selected imposes no constraint. #299: since a solver, a
// reduction or a problem can carry several tags from one category
// (ReduxISU/Redux#946), those arrays now hold every one of them, so a
// Greedy + Approximation solver's problem matches either checkbox.
//
// Exported for tests/unit/ only.
export function matchesSelectedFacets(tags, selected) {
  for (const facet of TAXONOMY) {
    const selectedOptions = selected[facet.key];
    if (!selectedOptions || selectedOptions.size === 0) {
      continue;
    }
    const tagValues = tagValueAsArray(tags[facet.key]);
    const matches = tagValues.some((optionKey) =>
      optionSatisfiesSelection(facet.key, optionKey, selectedOptions),
    );
    if (!matches) {
      return false;
    }
  }
  return true;
}

// #354: the options a facet offers, with their counts. Values come only from
// the backend's tag vocabulary (data/taxonomy.js's facetValues; Visualization
// Type's picture types until ReduxISU/Redux#841), never a frontend list.
//
// - While the vocabulary has not arrived (or failed to load) a vocabulary
//   facet's entry is `null`, which FacetSidebar shows as a loading or
//   "couldn't load" line rather than a guessed list.
// - Only values at least one problem has are offered. A value the backend
//   lists but nothing is tagged with yet would read "(0)", which looks like
//   "none exist" rather than "not tagged yet"; the Tags page lists those.
// - A selected value is always offered, even at 0 (a shared link's filter
//   that no longer matches anything, or one the vocabulary does not know),
//   so it can still be unticked.
//
// Counts are taken across the whole index (see file header), with the same
// optionSatisfiesSelection expansion matchesSelectedFacets uses -- a
// single-option Set here -- so "NP (n)" always names exactly how many results
// checking that box returns, never fewer. Each option carries the backend's
// `description` and `group` for the sidebar's info text.
//
// Exported for tests/unit/ only.
export function buildFacetOptions(index, vocabulary, selected = {}) {
  const facetOptions = {};
  for (const facet of TAXONOMY) {
    const values = facetValues(vocabulary, facet.key);
    if (!values) {
      facetOptions[facet.key] = null;
      continue;
    }
    const chosen = selected[facet.key] ?? new Set();
    const known = new Set(values.map((value) => value.key));
    const unknownChosen = [...chosen]
      .filter((key) => !known.has(key))
      .map((key) => ({ key, label: optionLabel(vocabulary, facet.key, key) }));
    facetOptions[facet.key] = [...values, ...unknownChosen]
      .map((value) => {
        const asSelection = new Set([value.key]);
        let count = 0;
        for (const tags of index.values()) {
          const tagValues = tagValueAsArray(tags[facet.key]);
          if (
            tagValues.some((optionKey) =>
              optionSatisfiesSelection(facet.key, optionKey, asSelection),
            )
          ) {
            count += 1;
          }
        }
        return {
          key: value.key,
          label: value.label,
          description: value.description ?? "",
          group: value.group ?? null,
          count,
        };
      })
      .filter((option) => option.count > 0 || chosen.has(option.key));
  }
  return facetOptions;
}

/**
 * @param {Map<string, Object>} index `Map<problemName, tags>` —
 *   useCatalogIndex()'s (T23/#32) return shape, or an equivalent empty Map
 *   while loading/unreachable (ground rule 6: empty Map in, empty results
 *   out, never a crash).
 * @param {Object} [options]
 * @param {Object} [options.selected] `{ [facetKey]: Set<optionKey> }` — the
 *   same shape FacetSidebar's `selected` prop already uses.
 * @param {string} [options.searchValue] Free-text search term, matched as a
 *   case-insensitive substring of the problem name OR of any tag the problem
 *   carries (its real display label, e.g. "NP" matches a problem tagged
 *   "NP-Complete" — see matchesSearchTerm).
 * @param {Map<string, string>} [options.codeToName] #279: useCatalogIndex()'s problem key ->
 *   display name map, so the search also matches a problem's key ("SAT3" finds 3SAT).
 * @param {Object} [options.reductionGraph] T59 (#134). `{ [fromName]:
 *   { [toName]: edge[] } }`, from useCatalogIndex()'s `reductionGraphByName`.
 *   Ignored when `reachabilitySource` is null.
 * @param {string|null} [options.reachabilitySource] T59 (#134). A problem
 *   name to filter reachability from, or null for no reachability filter.
 * @param {"oneHop"|"anyHops"} [options.reachabilityMode] T59 (#134). Whether
 *   reachability is a single reduction hop or the full transitive closure.
 * @param {Object|null} [options.vocabulary] #354: the backend's tag
 *   vocabulary (hooks/useTagVocabulary.js), the only source of each facet's
 *   values and labels. Null while it loads; see buildFacetOptions.
 * @returns {{
 *   results: Array<{name: string, tags: Object}>,
 *   facetOptions: Object,
 *   matchedTags: Object,
 * }}
 *   `results` — problems passing the search term, every active facet
 *   selection, and the reachability filter (if any), in the index's own
 *   iteration order.
 *   `facetOptions` — `{ [facetKey]: [{key, label, description, group, count}]
 *   | null }`, counted against the full index per option, ready for
 *   FacetSidebar's `facetOptions` prop (null: the values have not loaded).
 *   `matchedTags` — `selected` passed through unchanged, ready for
 *   ProblemCatalogCard's `matchedTags` prop (see file header).
 */
export function useCatalogFilters(
  index,
  {
    selected = {},
    searchValue = "",
    codeToName,
    reductionGraph = {},
    reachabilitySource = null,
    reachabilityMode = "oneHop",
    vocabulary = null,
  } = {},
) {
  const facetOptions = useMemo(
    () => buildFacetOptions(index, vocabulary, selected),
    [index, vocabulary, selected],
  );

  const reachableSet = useMemo(() => {
    return reachabilityMode === "anyHops"
      ? reachableAnyHops(reductionGraph, reachabilitySource)
      : reachableOneHop(reductionGraph, reachabilitySource);
  }, [reductionGraph, reachabilitySource, reachabilityMode]);

  const results = useMemo(() => {
    const query = searchValue.trim().toLowerCase();
    const nameToKey = new Map();
    for (const [key, name] of codeToName ?? []) nameToKey.set(name, key);
    const matched = [];
    for (const [name, tags] of index.entries()) {
      if (!matchesSearchTerm(name, tags, query, nameToKey.get(name), vocabulary)) {
        continue;
      }
      if (!matchesSelectedFacets(tags, selected)) {
        continue;
      }
      // reachableSet is null whenever reachabilitySource is null (see
      // reachableOneHop/reachableAnyHops above), so this AND's in as an
      // extra predicate only while the reachability filter is active — same
      // "no active selection imposes no constraint" rule the facet loop
      // above already follows.
      if (reachableSet && !reachableSet.has(name)) {
        continue;
      }
      matched.push({ name, tags });
    }
    return matched;
  }, [index, selected, searchValue, codeToName, reachableSet, vocabulary]);

  return { results, facetOptions, matchedTags: selected };
}
