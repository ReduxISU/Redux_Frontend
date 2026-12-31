// data/taxonomy.js
//
// The catalog's filter categories (facets) and the one way every tag value is read from the
// backend. #354: this site keeps no copy of the backend's tag values. Every value a filter
// offers, and every label and description a chip or card shows, comes from the backend's
// GET /Navigation/TagVocabulary (ReduxISU/Redux#1102), fetched once per visit by
// hooks/useTagVocabulary.js. There are no option lists, label tables or rename maps here to
// keep in step with the backend's enums, so a value the backend adds or renames shows up here
// with no frontend change.
//
// What does live here is what the backend does not own: each facet's own name ("Problem
// Type"), its accent color, whether it shows in the sidebar, and which vocabulary list it reads.
//
// The one exception is Visualization Type: its values are picture types, which the vocabulary
// does not list yet (its `visualizationType` list is the older renderer enum). Its options and
// the two maps below (PICTURE_TYPE_MAP, LEGACY_VISUALIZATION_TYPE_MAP) are the last copy of
// backend values in this site; they go once picture types come from the backend
// (ReduxISU/Redux#841).
//
// Pure data and functions only: no React, no fetching. tests/unit/noTagCopies.test.mjs fails if
// a new hard-coded list of backend tag values appears in data/.

// The backend's "no value" member. Never an option; kept as a tag so a card can say so.
export const UNCLASSIFIED = "Unclassified";

// #841: the Visualization Type facet's options, one per picture type this site can draw. The
// last copy of backend values in this site (see the header); delete it, with PICTURE_TYPE_MAP
// and LEGACY_VISUALIZATION_TYPE_MAP below, once picture types come from the backend.
const PICTURE_TYPE_OPTIONS = [
  { key: "graph", label: "Graph" },
  { key: "groupedGraph", label: "Grouped Graph" },
  { key: "bipartiteGraph", label: "Bipartite Graph" },
  { key: "layeredGraph", label: "Layered Graph" },
  { key: "flowNetwork", label: "Flow Network" },
  { key: "automaton", label: "Automaton" },
  { key: "searchTree", label: "Search Tree" },
  { key: "formula", label: "Formula" },
  { key: "nestedSet", label: "Nested Set" },
  { key: "packing", label: "Packing" },
  { key: "board", label: "Board" },
  { key: "table", label: "Table" },
  { key: "schedule", label: "Schedule" },
  { key: "geometry", label: "Geometry" },
  { key: "tripartiteMatching", label: "Tripartite Matching" },
  { key: "booleanCircuit", label: "Boolean Circuit" },
  { key: "codeTree", label: "Code Tree" },
  { key: "quantumCircuit", label: "Quantum Circuit" },
  { key: "unclassified", label: UNCLASSIFIED },
];

// The sidebar facets, in display order. `vocabulary` names the backend vocabulary list the
// facet's values come from (a key of the TagVocabulary response). #353 removed Computational
// Model: it had no backend source.
export const TAXONOMY = [
  {
    key: "problemType",
    // #6 q2 (2026-08-31): "Problem Type", not the mockup's "Problem Domain".
    label: "Problem Type",
    accentColor: "blue",
    sidebar: true,
    multiValued: true,
    vocabulary: "problemType",
  },
  {
    key: "problemVariant",
    // #299: Decision (yes/no question) or Optimization (best answer). A problem can be both.
    label: "Problem Variant",
    accentColor: "magenta",
    sidebar: true,
    multiValued: true,
    vocabulary: "problemVariant",
  },
  {
    key: "complexityClass",
    label: "Complexity Class",
    accentColor: "amber",
    sidebar: true,
    // #6 (2026-09-01): one facet for classical and quantum classes; the vocabulary's `group`
    // says which is which.
    multiValued: true,
    vocabulary: "complexityClass",
  },
  {
    key: "solverType",
    label: "Solver Type",
    accentColor: "salmon-red",
    sidebar: true,
    multiValued: true,
    vocabulary: "solverType",
  },
  {
    key: "solverComplexity",
    label: "Solver Complexity",
    accentColor: "coral",
    sidebar: true,
    multiValued: false,
    // Each solver's `complexityGroup` (ReduxISU/Redux#1103), worked out by the backend from its
    // worst-case Big-O on the same scale reductions use.
    vocabulary: "complexityGroup",
  },
  {
    key: "reductionType",
    label: "Reduction Type",
    accentColor: "violet",
    sidebar: true,
    // Garey & Johnson's proof techniques (issue #31).
    multiValued: false,
    vocabulary: "reductionType",
  },
  {
    key: "reductionCost",
    label: "Reduction Cost",
    accentColor: "violet",
    sidebar: true,
    multiValued: false,
    vocabulary: "reductionCost",
  },
  {
    key: "visualizationType",
    label: "Visualization Type",
    accentColor: "green",
    sidebar: true,
    // Each visualization draws exactly one picture type.
    multiValued: false,
    // No vocabulary list yet: see PICTURE_TYPE_OPTIONS and #841.
    options: PICTURE_TYPE_OPTIONS,
  },
];

const TAXONOMY_BY_KEY = new Map(TAXONOMY.map((facet) => [facet.key, facet]));

/** @returns {Object|undefined} The facet with this key. */
export function facetByKey(facetKey) {
  return TAXONOMY_BY_KEY.get(facetKey);
}

// --- Backend names -> option keys -------------------------------------------------------

/**
 * The option key for a backend enum member name: the name in camelCase, with a leading
 * acronym kept together ("BruteForce" -> "bruteForce", "NPComplete" -> "npComplete",
 * "MIPStar" -> "mipStar", "BQP" -> "bqp"). The keys are what the URL and saved filters hold,
 * so they stay the same whichever list a name comes from.
 *
 * @param {string} memberName e.g. "BruteForce".
 * @returns {string}
 */
export function optionKey(memberName) {
  let upperRunLength = 0;
  while (upperRunLength < memberName.length && /[A-Z]/.test(memberName[upperRunLength])) {
    upperRunLength++;
  }
  if (upperRunLength === 0) return memberName;
  if (upperRunLength === memberName.length) return memberName.toLowerCase();
  if (upperRunLength === 1) return memberName.charAt(0).toLowerCase() + memberName.slice(1);
  return (
    memberName.slice(0, upperRunLength - 1).toLowerCase() + memberName.slice(upperRunLength - 1)
  );
}

/**
 * The option keys an item's raw backend tag list stands for, the same keys the sidebar uses,
 * so a card's chip and the sidebar checkbox for one tag always agree. "Unclassified", blanks
 * and repeats are dropped.
 *
 * @param {string[]} memberNames Raw backend member names, e.g. ["Greedy", "Approximation"].
 * @returns {string[]} e.g. ["greedy", "approximation"].
 */
export function backendOptionKeys(memberNames) {
  const keys = [];
  for (const name of memberNames ?? []) {
    if (typeof name !== "string" || !name || name === UNCLASSIFIED) continue;
    const key = optionKey(name);
    if (!keys.includes(key)) keys.push(key);
  }
  return keys;
}

/**
 * A readable stand-in label made from a name or key ("divideAndConquer" -> "Divide And
 * Conquer"), for a value the vocabulary does not know: one from an old shared link, or any
 * value while the vocabulary is still loading or failed to load. Never a substitute for the
 * backend's label once it has one.
 */
function fallbackLabel(nameOrKey) {
  if (typeof nameOrKey !== "string" || !nameOrKey) return "";
  const pascal = nameOrKey.charAt(0).toUpperCase() + nameOrKey.slice(1);
  return pascal.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
}

// --- The backend's tag vocabulary --------------------------------------------------------

/**
 * The raw GET /Navigation/TagVocabulary response, checked and keyed for lookup:
 * `{ [vocabularyKey]: [{ key, name, label, description, group }] }`, each list in the
 * backend's display order. A malformed entry is skipped; a missing label falls back to one
 * made from the name. Returns null for anything that is not an object, so callers can tell
 * "not loaded" from "loaded, empty".
 *
 * @param {Object} raw
 * @returns {Object<string, {key: string, name: string, label: string, description: string,
 *   group: string|null}[]>|null}
 */
export function normalizeTagVocabulary(raw) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const vocabulary = {};
  for (const [rawKey, entries] of Object.entries(raw)) {
    if (!Array.isArray(entries)) continue;
    // The backend serializes keys in camelCase; accept PascalCase too.
    const vocabularyKey = rawKey.charAt(0).toLowerCase() + rawKey.slice(1);
    const seen = new Set();
    vocabulary[vocabularyKey] = [];
    for (const entry of entries) {
      const name = entry?.name;
      if (typeof name !== "string" || !name || name === UNCLASSIFIED) continue;
      const key = optionKey(name);
      if (seen.has(key)) continue;
      seen.add(key);
      vocabulary[vocabularyKey].push({
        key,
        name,
        label: typeof entry.label === "string" && entry.label ? entry.label : fallbackLabel(name),
        description: typeof entry.description === "string" ? entry.description : "",
        group: typeof entry.group === "string" && entry.group ? entry.group : null,
      });
    }
  }
  return vocabulary;
}

/**
 * Every value one facet can take, in display order: the facet's vocabulary list, or for
 * Visualization Type its picture-type options (#841). Null while the vocabulary is not loaded
 * (or the backend sent no list for the facet), so a caller shows a loading state rather than
 * a guess.
 *
 * @param {Object|null} vocabulary normalizeTagVocabulary's result.
 * @param {string} facetKey
 * @returns {{key: string, label: string, description?: string, group?: string|null}[]|null}
 */
export function facetValues(vocabulary, facetKey) {
  const facet = TAXONOMY_BY_KEY.get(facetKey);
  if (!facet) return null;
  if (facet.options) return facet.options;
  const list = vocabulary?.[facet.vocabulary];
  return Array.isArray(list) ? list : null;
}

/** The vocabulary entry for one facet's option key, if the backend knows it. */
export function tagValue(vocabulary, facetKey, key) {
  return facetValues(vocabulary, facetKey)?.find((value) => value.key === key);
}

/**
 * The display label for one facet's option key ("npComplete" -> "NP-Complete"), from the
 * backend's vocabulary. A key it does not know (a stale shared link, or the vocabulary still
 * loading) gets a readable stand-in made from the key, so it still renders and can be removed.
 */
export function optionLabel(vocabulary, facetKey, key) {
  return tagValue(vocabulary, facetKey, key)?.label ?? fallbackLabel(key);
}

/** The backend's description for one facet's option key, or "" when there is none. */
export function optionDescription(vocabulary, facetKey, key) {
  return tagValue(vocabulary, facetKey, key)?.description ?? "";
}

/**
 * The display label for one raw backend member name ("BruteForce" -> "Brute Force"), read the
 * same way the catalog reads it, for the workbench's tags and info cards.
 *
 * @param {Object|null} vocabulary
 * @param {string} facetKey One of TAXONOMY's facet keys (reductions' running-time groups use
 *   "solverComplexity", which reads the same ComplexityGroup list).
 * @param {string|null|undefined} memberName
 * @returns {string|undefined} Undefined when the backend sent nothing or "Unclassified".
 */
export function backendEnumLabel(vocabulary, facetKey, memberName) {
  if (typeof memberName !== "string" || !memberName || memberName === UNCLASSIFIED) {
    return undefined;
  }
  return optionLabel(vocabulary, facetKey, optionKey(memberName));
}

// --- Visualization Type: picture types (last copy, #841) ---------------------------------

// The backend's `pictureType` (Navigation/Batch/allInfo, ReduxISU/Redux#841) -> the
// Visualization Type facet's option key. `GraphLaTeX` and `QuantumCircuitQjs` are the same
// pictures drawn another way, so they share the Graph and Quantum Circuit options.
// #354: this and LEGACY_VISUALIZATION_TYPE_MAP below are the last copy of backend values in
// this site, kept until picture types come from the backend (ReduxISU/Redux#841).
export const PICTURE_TYPE_MAP = {
  Graph: "graph",
  GraphLaTeX: "graph",
  GroupedGraph: "groupedGraph",
  BipartiteGraph: "bipartiteGraph",
  LayeredGraph: "layeredGraph",
  FlowNetwork: "flowNetwork",
  Automaton: "automaton",
  SearchTree: "searchTree",
  Formula: "formula",
  NestedSet: "nestedSet",
  Packing: "packing",
  Board: "board",
  Table: "table",
  Schedule: "schedule",
  Geometry: "geometry",
  TripartiteMatching: "tripartiteMatching",
  BooleanCircuit: "booleanCircuit",
  CodeTree: "codeTree",
  QuantumCircuit: "quantumCircuit",
  QuantumCircuitQjs: "quantumCircuit",
};

// The legacy `visualizationType` -> the picture type it draws, for a visualization with no
// `pictureType`. `Unimplemented` is the backend saying nothing draws it, so it maps to no
// option and the visualization is not counted. Last copy, see PICTURE_TYPE_MAP and #841.
export const LEGACY_VISUALIZATION_TYPE_MAP = {
  GraphD3: "graph",
  GraphLaTeX: "graph",
  BooleanSatisfiability: "formula",
  SetD3: "nestedSet",
  DynamicTable: "table",
  QuantumCircuitD3: "quantumCircuit",
  QuantumCircuitQjs: "quantumCircuit",
  PumpSchedule: "schedule",
  Unimplemented: null,
};

/**
 * One visualization's Visualization Type option key, or `null` when it draws nothing. This is
 * the one test for "does this problem have a visualization" (hooks/useCatalogIndex.js uses it
 * for both the card's chips and its complete check, so the two always agree).
 *
 * A legacy type of `Unimplemented` wins over everything. Otherwise a `pictureType` names the
 * option, then the legacy type does. A type neither map knows, or no type at all, is
 * "unclassified": still a visualization, just one with no picture-type label here.
 *
 * @param {string|null|undefined} pictureType The backend's `pictureType`.
 * @param {string|null|undefined} legacyVisualizationType The backend's `visualizationType`.
 * @returns {string|null}
 */
export function derivePictureTypeOption(pictureType, legacyVisualizationType) {
  if (legacyVisualizationType === "Unimplemented") return null;
  if (typeof pictureType === "string" && pictureType) {
    return PICTURE_TYPE_MAP[pictureType] ?? "unclassified";
  }
  if (typeof legacyVisualizationType === "string" && legacyVisualizationType) {
    return LEGACY_VISUALIZATION_TYPE_MAP[legacyVisualizationType] ?? "unclassified";
  }
  return "unclassified";
}

/**
 * #229: the backend's `pictureType` -> its display label, the same label the catalog's
 * Visualization Type chip shows. A picture type PICTURE_TYPE_MAP does not know is labelled from
 * its own name.
 *
 * @param {string|null|undefined} pictureType
 * @returns {string|undefined} Undefined when the visualization declares none.
 */
export function pictureTypeLabel(pictureType) {
  if (typeof pictureType !== "string" || !pictureType) return undefined;
  const key = PICTURE_TYPE_MAP[pictureType];
  if (!key) return fallbackLabel(pictureType);
  return PICTURE_TYPE_OPTIONS.find((option) => option.key === key)?.label ?? fallbackLabel(key);
}
