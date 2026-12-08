// lib/homeFilters.js
//
// The Home page's filter selection (`{ [facetKey]: Set<optionKey> }`, one entry per
// data/taxonomy.js facet), turned into and read back from its two saved forms: the URL query
// (#150, shareable links) and this browser's localStorage (#154, last-viewed filters). Pure
// functions only, so the unit tests can load them without React or a router; pages/index.js
// owns the router and the storage calls. See that file's header for how the two forms are
// used together.
//
// Both readers keep only what the current taxonomy knows. A link or a saved value from before
// a facet was removed (Computational Model, #353) or an option renamed still opens the page:
// the unknown facet or option is ignored, never an error.

import { facetValues, TAXONOMY } from "../data/taxonomy";

// The shape of an option key (data/taxonomy.js's optionKey output, e.g. "bruteForce"). #354:
// every facet's values come from the backend's tag vocabulary, which has not arrived when a
// link is first read, so the readers below keep any well-formed key, and pruneSelection()
// drops the ones the vocabulary does not have once it arrives. Visualization Type, whose
// picture types are still listed here (ReduxISU/Redux#841), is checked against that list.
const OPTION_KEY_SHAPE = /^[a-z][A-Za-z0-9]*$/;

/** Whether `key` can be kept for `facet` before the vocabulary is known. */
function isAcceptableKey(facet, key) {
  if (typeof key !== "string") return false;
  if (facet.options) return facet.options.some((option) => option.key === key);
  return OPTION_KEY_SHAPE.test(key);
}

/** An empty Set for every facet: nothing selected. */
export function buildEmptySelection() {
  const selection = {};
  for (const facet of TAXONOMY) {
    selection[facet.key] = new Set();
  }
  return selection;
}

// #150: `?<facetKey>=a,b,c` -> `{ [facetKey]: Set<optionKey> }`, one entry
// per taxonomy facet. Unknown facet keys in the URL are ignored (some other
// param this page doesn't own) and unknown option keys within a known facet
// are dropped -- a stale or hand-typed link degrades to "that option isn't
// selected" rather than throwing or selecting something that doesn't exist.
export function selectionFromQuery(query) {
  const selection = buildEmptySelection();
  for (const facet of TAXONOMY) {
    const raw = query[facet.key];
    if (typeof raw !== "string" || raw === "") continue;
    const keys = raw.split(",").filter((key) => isAcceptableKey(facet, key));
    selection[facet.key] = new Set(keys);
  }
  return selection;
}

// #150: the inverse of selectionFromQuery -- only facets with at least one
// option selected get an entry, so a fully-cleared filter set contributes
// nothing to the URL.
export function queryFromSelection(selected) {
  const entries = {};
  for (const facet of TAXONOMY) {
    const keys = Array.from(selected[facet.key] ?? []);
    if (keys.length > 0) {
      entries[facet.key] = keys.join(",");
    }
  }
  return entries;
}

// #154: whether router.query carries any of the Home page's own filter
// params, as opposed to being a plain/bare visit. Used only to decide which
// source -- the URL or localStorage -- supplies the initial filter state;
// see pages/index.js's header comment for the precedence. Mirrors
// selectionFromQuery/queryFromSelection's own notion of "empty": a facet
// key or `q` present but set to "" doesn't count as a real param any more
// than queryFromSelection would ever write one out. A param for a facet the
// taxonomy no longer has (`?computationalModel=`, #353) isn't one of the
// page's params either, so a link carrying only that opens like a bare visit.
export function hasUrlFilterParams(query) {
  if (typeof query.q === "string" && query.q !== "") return true;
  if (typeof query.reachFrom === "string" && query.reachFrom !== "") return true;
  return TAXONOMY.some((facet) => typeof query[facet.key] === "string" && query[facet.key] !== "");
}

// #154: `selected`'s per-facet Sets -> a JSON-serializable shape for
// localStorage. Same facet-by-facet idea as queryFromSelection above, but as
// arrays under their own facet key rather than comma-joined strings --
// JSON already has arrays, so there's no reason to flatten to a string just
// to parse it back out on the next read.
export function selectionToStored(selected) {
  const stored = {};
  for (const facet of TAXONOMY) {
    stored[facet.key] = Array.from(selected[facet.key] ?? []);
  }
  return stored;
}

// #154: the localStorage equivalent of selectionFromQuery above, and the
// inverse of selectionToStored -- same defensive shape (an unrecognized
// facet key is ignored, an unrecognized option key within a known facet is
// dropped), since a value read back from a previous visit can be just as
// stale as a hand-typed URL if the taxonomy has changed since it was
// written.
export function selectionFromStored(storedSelected) {
  const selection = buildEmptySelection();
  if (storedSelected === null || typeof storedSelected !== "object") return selection;
  for (const facet of TAXONOMY) {
    const raw = storedSelected[facet.key];
    if (!Array.isArray(raw)) continue;
    const keys = raw.filter((key) => isAcceptableKey(facet, key));
    selection[facet.key] = new Set(keys);
  }
  return selection;
}

/**
 * Drops, from each facet, the selected keys the backend's vocabulary does not have (a value
 * renamed or removed since a link was shared), once the vocabulary has arrived. A key the
 * vocabulary has stays selected even when nothing is tagged with it, so the visitor sees the
 * filter and can remove it. Returns `selected` itself when nothing changes, so a caller can
 * run it on every update without a render loop.
 *
 * @param {Object<string, Set<string>>} selected
 * @param {Object|null} vocabulary data/taxonomy.js's normalizeTagVocabulary shape.
 */
export function pruneSelection(selected, vocabulary) {
  let next = selected;
  for (const facet of TAXONOMY) {
    if (facet.options) continue;
    const options = facetValues(vocabulary, facet.key);
    const chosen = selected[facet.key];
    if (!options || options.length === 0 || !chosen || chosen.size === 0) continue;
    const live = new Set(options.map((option) => option.key));
    const kept = [...chosen].filter((key) => live.has(key));
    if (kept.length === chosen.size) continue;
    if (next === selected) next = { ...selected };
    next[facet.key] = new Set(kept);
  }
  return next;
}
