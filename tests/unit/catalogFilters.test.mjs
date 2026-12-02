// tests/unit/catalogFilters.test.mjs
//
// #299: the Home sidebar's filtering and option lists (hooks/useCatalogFilters.js) with
// several tags per category. #354: every facet's values, labels and descriptions come from the
// backend's tag vocabulary (a saved copy of GET /Navigation/TagVocabulary is the test data);
// only values some problem has are offered, and a selected value always is.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { normalizeTagVocabulary } from "../../data/taxonomy.js";
import { buildFacetOptions, matchesSelectedFacets } from "../../hooks/useCatalogFilters.js";

const VOCABULARY = normalizeTagVocabulary(
  JSON.parse(readFileSync(new URL("./tagVocabulary.fixture.json", import.meta.url), "utf8")),
);

// Tags in useCatalogIndex()'s shape (option keys, one array per facet).
const INDEX = new Map([
  [
    "Bin Packing",
    {
      problemType: ["storageAndRetrieval"],
      problemVariant: ["optimization"],
      complexityClass: ["npComplete"],
      solverType: ["greedy", "approximation"],
      solverComplexity: ["polynomial", "exponential"],
      reductionType: [],
    },
  ],
  [
    "Clique",
    {
      problemType: ["graphTheory"],
      problemVariant: ["decision"],
      complexityClass: ["npComplete"],
      solverType: ["bruteForce"],
      solverComplexity: ["exponential"],
      reductionType: ["restriction", "componentDesign"],
    },
  ],
  [
    "Max Cut",
    {
      problemType: ["networkDesign", "graphTheory"],
      problemVariant: ["decision", "optimization"],
      complexityClass: ["npHard"],
      solverType: ["bruteForce"],
      solverComplexity: ["exponential"],
      reductionType: [],
    },
  ],
  // A problem from a backend with no problemVariants.
  [
    "Sudoku",
    { problemType: ["gamesAndPuzzles"], complexityClass: ["bqp"], solverType: ["bruteForce"] },
  ],
]);

function namesMatching(selected) {
  return [...INDEX]
    .filter(([, tags]) => matchesSelectedFacets(tags, selected))
    .map(([name]) => name);
}

function optionCounts(facetOptions, facetKey) {
  return Object.fromEntries(facetOptions[facetKey].map((option) => [option.key, option.count]));
}

describe("any-tag matching", () => {
  test("an item matches when any of its tags is selected", () => {
    assert.deepEqual(namesMatching({ solverType: new Set(["approximation"]) }), ["Bin Packing"]);
    assert.deepEqual(namesMatching({ solverType: new Set(["greedy"]) }), ["Bin Packing"]);
    assert.deepEqual(namesMatching({ reductionType: new Set(["componentDesign"]) }), ["Clique"]);
    assert.deepEqual(namesMatching({ problemType: new Set(["graphTheory"]) }), [
      "Clique",
      "Max Cut",
    ]);
  });

  test("several options in one facet are OR'd, facets are AND'd", () => {
    const selected = {
      solverType: new Set(["approximation", "bruteForce"]),
      problemType: new Set(["graphTheory"]),
    };
    assert.deepEqual(namesMatching(selected), ["Clique", "Max Cut"]);
  });

  test("option counts count every tag of a multi-tag item", () => {
    const counts = optionCounts(buildFacetOptions(INDEX, VOCABULARY), "solverType");
    assert.equal(counts.greedy, 1);
    assert.equal(counts.approximation, 1);
    assert.equal(counts.bruteForce, 3);
  });
});

describe("values from the backend's vocabulary", () => {
  test("labels, descriptions and groups are the backend's own", () => {
    const facetOptions = buildFacetOptions(INDEX, VOCABULARY);
    const npComplete = facetOptions.complexityClass.find((option) => option.key === "npComplete");
    assert.equal(npComplete.label, "NP-Complete");
    assert.equal(npComplete.group, "Classical");
    assert.match(npComplete.description, /NP/);
    const bqp = facetOptions.complexityClass.find((option) => option.key === "bqp");
    assert.equal(bqp.group, "Quantum");
    const bruteForce = facetOptions.solverType.find((option) => option.key === "bruteForce");
    assert.equal(bruteForce.label, "Brute Force");
  });

  test("only values some problem has are offered, in the backend's order, with no (0)", () => {
    const facetOptions = buildFacetOptions(INDEX, VOCABULARY);
    assert.deepEqual(
      facetOptions.solverType.map((option) => option.key),
      ["bruteForce", "greedy", "approximation"],
    );
    assert.deepEqual(
      facetOptions.solverComplexity.map((option) => [option.key, option.label, option.count]),
      [
        ["polynomial", "Polynomial", 1],
        ["exponential", "Exponential", 3],
      ],
    );
    for (const options of Object.values(facetOptions)) {
      for (const option of options) assert.ok(option.count > 0, `${option.key} has (0)`);
    }
  });

  test("a selected value with nothing tagged is still offered, so it can be unticked", () => {
    const selected = { solverType: new Set(["backtracking"]) };
    const options = buildFacetOptions(INDEX, VOCABULARY, selected).solverType;
    assert.deepEqual(
      options.find((option) => option.key === "backtracking"),
      {
        key: "backtracking",
        label: "Backtracking",
        description: VOCABULARY.solverType.find((value) => value.key === "backtracking")
          .description,
        group: null,
        count: 0,
      },
    );
  });

  test("a selected value the vocabulary doesn't know still shows, with a readable label", () => {
    const selected = { solverType: new Set(["retiredSolverKind"]) };
    const options = buildFacetOptions(INDEX, VOCABULARY, selected).solverType;
    const stale = options.find((option) => option.key === "retiredSolverKind");
    assert.equal(stale.label, "Retired Solver Kind");
    assert.equal(stale.count, 0);
  });

  test("nothing is offered until the vocabulary arrives: null, not a frontend list", () => {
    const facetOptions = buildFacetOptions(INDEX, null);
    for (const facetKey of [
      "problemType",
      "problemVariant",
      "complexityClass",
      "solverType",
      "solverComplexity",
      "reductionType",
      "reductionCost",
    ]) {
      assert.equal(facetOptions[facetKey], null, facetKey);
    }
  });

  test("Visualization Type still lists its picture types (ReduxISU/Redux#841)", () => {
    const index = new Map([["A", { visualizationType: ["graph"] }]]);
    assert.deepEqual(buildFacetOptions(index, null).visualizationType, [
      { key: "graph", label: "Graph", description: "", group: null, count: 1 },
    ]);
  });
});

describe("Problem Variant facet", () => {
  test("filters on Decision / Optimization, a problem with both matching either", () => {
    assert.deepEqual(namesMatching({ problemVariant: new Set(["decision"]) }), [
      "Clique",
      "Max Cut",
    ]);
    assert.deepEqual(namesMatching({ problemVariant: new Set(["optimization"]) }), [
      "Bin Packing",
      "Max Cut",
    ]);
  });

  test("a problem with no variants never matches a variant filter, and doesn't crash", () => {
    assert.ok(!namesMatching({ problemVariant: new Set(["decision"]) }).includes("Sudoku"));
    assert.ok(namesMatching({ problemVariant: new Set() }).includes("Sudoku"));
  });
});

describe("Complexity Class facet", () => {
  test("NP finds NP-Complete and NP-Hard problems too", () => {
    assert.deepEqual(namesMatching({ complexityClass: new Set(["np"]) }), [
      "Bin Packing",
      "Clique",
      "Max Cut",
    ]);
    const np = buildFacetOptions(INDEX, VOCABULARY, {}).complexityClass.find(
      (option) => option.key === "np",
    );
    assert.equal(np.count, 3);
  });
});
