// tests/unit/homeFilters.test.mjs
//
// The Home page's filter selection read from and written to the URL (#150) and localStorage
// (#154), lib/homeFilters.js. #353 removed the Computational Model facet: a link or a saved
// value from before then must still open the page, with that filter ignored.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { TAXONOMY } from "../../data/taxonomy.js";
import {
  buildEmptySelection,
  hasUrlFilterParams,
  queryFromSelection,
  selectionFromQuery,
  selectionFromStored,
  selectionToStored,
} from "../../lib/homeFilters.js";

const STALE_QUERY = { computationalModel: "turingMachines,quantumModels" };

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

  test("unknown option keys within a known facet are dropped", () => {
    const selection = selectionFromQuery({ problemType: "logic,noSuchType" });
    assert.deepEqual([...selection.problemType], ["logic"]);
  });

  test("empty params don't count as filters", () => {
    assert.equal(hasUrlFilterParams({ q: "", problemType: "" }), false);
  });
});
