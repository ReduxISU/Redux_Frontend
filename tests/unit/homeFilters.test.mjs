// tests/unit/homeFilters.test.mjs
//
// The Home page's filter selection read from and written to the URL (#150) and localStorage
// (#154), lib/homeFilters.js. #353 removed the Computational Model facet: a link or a saved
// value from before then must still open the page, with that filter ignored. #354: every
// facet's values come from the backend's tag vocabulary, so a link keeps any well-formed key
// until the vocabulary arrives, then drops the keys the backend doesn't have.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { normalizeTagVocabulary, TAXONOMY } from "../../data/taxonomy.js";
import {
  buildEmptySelection,
  hasUrlFilterParams,
  pruneSelection,
  queryFromSelection,
  selectionFromQuery,
  selectionFromStored,
  selectionToStored,
} from "../../lib/homeFilters.js";

const STALE_QUERY = { computationalModel: "turingMachines,quantumModels" };

const VOCABULARY = normalizeTagVocabulary(
  JSON.parse(readFileSync(new URL("./tagVocabulary.fixture.json", import.meta.url), "utf8")),
);

describe("Computational Model is gone (#353)", () => {
  test("the taxonomy has no Computational Model facet", () => {
    assert.equal(
      TAXONOMY.some((facet) => facet.key === "computationalModel"),
      false,
    );
  });

  test("an old link with only a Computational Model filter selects nothing", () => {
    assert.deepEqual(selectionFromQuery(STALE_QUERY), buildEmptySelection());
    assert.equal("computationalModel" in selectionFromQuery(STALE_QUERY), false);
  });

  test("an old link with only a Computational Model filter opens like a bare visit", () => {
    assert.equal(hasUrlFilterParams(STALE_QUERY), false);
  });

  test("an old link keeps its other filters and drops the Computational Model one", () => {
    const query = { ...STALE_QUERY, problemType: "logic,graphTheory", q: "sat" };
    assert.equal(hasUrlFilterParams(query), true);
    const selection = selectionFromQuery(query);
    assert.deepEqual([...selection.problemType], ["logic", "graphTheory"]);
    assert.equal("computationalModel" in selection, false);
    assert.deepEqual(queryFromSelection(selection), { problemType: "logic,graphTheory" });
  });

  test("a saved selection from before #353 loads without the Computational Model filter", () => {
    const selection = selectionFromStored({
      computationalModel: ["automata"],
      complexityClass: ["npComplete"],
    });
    assert.deepEqual([...selection.complexityClass], ["npComplete"]);
    assert.equal("computationalModel" in selection, false);
    assert.equal("computationalModel" in selectionToStored(selection), false);
  });
});

describe("homeFilters round trip", () => {
  test("an empty selection writes no params", () => {
    assert.deepEqual(queryFromSelection(buildEmptySelection()), {});
  });

  test("a selection survives the URL and localStorage", () => {
    const selection = buildEmptySelection();
    selection.problemType = new Set(["logic"]);
    selection.complexityClass = new Set(["np", "bqp"]);
    assert.deepEqual(selectionFromQuery(queryFromSelection(selection)), selection);
    assert.deepEqual(selectionFromStored(selectionToStored(selection)), selection);
  });

  test("unknown option keys are dropped once the vocabulary arrives", () => {
    const selection = selectionFromQuery({ problemType: "logic,noSuchType" });
    assert.deepEqual([...pruneSelection(selection, VOCABULARY).problemType], ["logic"]);
  });

  test("an unknown picture type is dropped right away (its list is still here, #841)", () => {
    const selection = selectionFromQuery({ visualizationType: "graph,noSuchPicture" });
    assert.deepEqual([...selection.visualizationType], ["graph"]);
  });

  test("empty params don't count as filters", () => {
    assert.equal(hasUrlFilterParams({ q: "", problemType: "" }), false);
  });
});

describe("backend facets in links and saved selections", () => {
  test("a shared link keeps its Solver Type filter while the vocabulary loads", () => {
    const selection = selectionFromQuery({ solverType: "bruteForce,greedy" });
    assert.deepEqual([...selection.solverType], ["bruteForce", "greedy"]);
  });

  test("a saved Solver Type selection loads too", () => {
    const selection = selectionFromStored({ solverType: ["backtracking"] });
    assert.deepEqual([...selection.solverType], ["backtracking"]);
  });

  test("a value that isn't shaped like an option key is dropped right away", () => {
    const selection = selectionFromQuery({ solverType: "bruteForce,<script>,Exact" });
    assert.deepEqual([...selection.solverType], ["bruteForce"]);
  });

  test("once the vocabulary arrives, keys the backend doesn't have are dropped", () => {
    const selection = selectionFromQuery({ solverType: "bruteForce,exact" });
    assert.deepEqual([...pruneSelection(selection, VOCABULARY).solverType], ["bruteForce"]);
  });

  test("a value the backend has stays selected even if nothing is tagged with it", () => {
    const selection = selectionFromQuery({ solverComplexity: "constant" });
    assert.equal(pruneSelection(selection, VOCABULARY), selection);
  });

  test("nothing is dropped before the vocabulary arrives, and an unchanged selection is the same object", () => {
    const selection = selectionFromQuery({ solverType: "bruteForce,exact" });
    assert.equal(pruneSelection(selection, null), selection);
    const known = selectionFromQuery({ solverType: "bruteForce" });
    assert.equal(pruneSelection(known, VOCABULARY), known);
  });
});
