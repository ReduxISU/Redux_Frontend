// tests/unit/tagList.test.mjs
//
// #299: data/tagList.js's tagList(), and the problem-level tags built from it
// (data/problemTags.js's problemInfoTags), against both backend shapes: one with
// ReduxISU/Redux#946's tag lists, and one from before it with only the single fields.
// #354: everything comes from the backend; there is no frontend overlay to fall back on.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { problemInfoTags } from "../../data/problemTags.js";
import { tagList } from "../../data/tagList.js";
import { backendOptionKeys, optionKey } from "../../data/taxonomy.js";

describe("tagList", () => {
  test("reads the list field, in the backend's order", () => {
    const solver = { solverType: "Greedy", solverTypes: ["Greedy", "Approximation"] };
    assert.deepEqual(tagList(solver, "solverTypes", "solverType"), ["Greedy", "Approximation"]);
  });

  test("prefers the list over the single field", () => {
    const edge = { reductionType: "Restriction", reductionTypes: ["ComponentDesign"] };
    assert.deepEqual(tagList(edge, "reductionTypes", "reductionType"), ["ComponentDesign"]);
  });

  test("falls back to the single field on a backend from before #946", () => {
    assert.deepEqual(tagList({ solverType: "BruteForce" }, "solverTypes", "solverType"), [
      "BruteForce",
    ]);
  });

  test("an empty list stays empty rather than reading the single field", () => {
    const solver = { solverType: "Unclassified", solverTypes: [] };
    assert.deepEqual(tagList(solver, "solverTypes", "solverType"), []);
  });

  test("returns [] when neither field is there", () => {
    assert.deepEqual(tagList({}, "solverTypes", "solverType"), []);
    assert.deepEqual(tagList({ solverType: "" }, "solverTypes", "solverType"), []);
    assert.deepEqual(tagList(undefined, "solverTypes", "solverType"), []);
    assert.deepEqual(tagList(null, "problemVariants"), []);
  });

  test("a list with no single field (problemVariants) has no fallback", () => {
    assert.deepEqual(tagList({ problemVariants: ["Optimization"] }, "problemVariants"), [
      "Optimization",
    ]);
    assert.deepEqual(tagList({ problemVariant: "Decision" }, "problemVariants"), []);
  });

  test("drops empty and non-string entries, keeps raw member names", () => {
    const item = { solverTypes: ["Heuristic", "", null, 3, "Unclassified"] };
    assert.deepEqual(tagList(item, "solverTypes", "solverType"), ["Heuristic", "Unclassified"]);
  });
});

describe("problemInfoTags", () => {
  test("reads every problem type and variant the backend lists", () => {
    const tags = problemInfoTags({
      complexityClass: "NPHard",
      problemType: "NetworkDesign",
      problemTypes: ["NetworkDesign", "GraphTheory"],
      problemVariants: ["Decision", "Optimization"],
    });
    assert.deepEqual(tags.problemType, ["networkDesign", "graphTheory"]);
    assert.deepEqual(tags.problemVariant, ["decision", "optimization"]);
    assert.deepEqual(tags.complexityClass, ["npHard"]);
  });

  test("reads the single problemType on a backend from before #946", () => {
    const tags = problemInfoTags({ problemType: "GraphTheory" });
    assert.deepEqual(tags.problemType, ["graphTheory"]);
    assert.deepEqual(tags.problemVariant, []);
  });

  test("a problem with no real type is Unclassified, with no frontend guess", () => {
    assert.deepEqual(problemInfoTags({}).problemType, ["Unclassified"]);
    assert.deepEqual(problemInfoTags({ problemTypes: ["Unclassified"] }).problemType, [
      "Unclassified",
    ]);
  });

  test("quantum complexity classes come from the backend's own complexityClass", () => {
    assert.deepEqual(problemInfoTags({ complexityClass: "EQP" }).complexityClass, ["eqp"]);
    assert.deepEqual(problemInfoTags({ complexityClass: "BQP" }).complexityClass, ["bqp"]);
  });

  test("reads every complexity class the backend lists (Redux#1109)", () => {
    const tags = problemInfoTags({
      complexityClass: "NPHard",
      complexityClasses: ["NPHard", "APXComplete"],
    });
    assert.deepEqual(tags.complexityClass, ["npHard", "apxComplete"]);
  });

  test("reads the single complexityClass on a backend from before Redux#1109", () => {
    assert.deepEqual(problemInfoTags({ complexityClass: "NPComplete" }).complexityClass, [
      "npComplete",
    ]);
  });

  test("nothing declared is Unclassified, not a crash", () => {
    const tags = problemInfoTags(undefined);
    assert.deepEqual(tags.problemType, ["Unclassified"]);
    assert.deepEqual(tags.complexityClass, ["Unclassified"]);
    assert.deepEqual(tags.problemVariant, []);
  });

  test("drops Unclassified from the variants", () => {
    const tags = problemInfoTags({ problemVariants: ["Unclassified"] });
    assert.deepEqual(tags.problemVariant, []);
  });
});

describe("option keys", () => {
  test("a backend name keys the same way wherever it comes from", () => {
    assert.equal(optionKey("BruteForce"), "bruteForce");
    assert.equal(optionKey("NPComplete"), "npComplete");
    assert.equal(optionKey("MIPStar"), "mipStar");
    assert.equal(optionKey("BQP"), "bqp");
    assert.equal(optionKey("P"), "p");
    assert.equal(optionKey("LogLinear"), "logLinear");
  });

  test("backendOptionKeys drops Unclassified, blanks and repeats", () => {
    assert.deepEqual(backendOptionKeys(["Greedy", "Unclassified", "", null, "Greedy", "Quantum"]), [
      "greedy",
      "quantum",
    ]);
    assert.deepEqual(backendOptionKeys(undefined), []);
  });
});
