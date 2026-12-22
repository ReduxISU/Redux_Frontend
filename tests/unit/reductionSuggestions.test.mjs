// reductionSuggestions: which problems "Add a reduction to…" offers (#384), by the textbook rule.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  isHard,
  isPolynomial,
  reductionSuggestions,
  reductionTemplateUrl,
} from "../../lib/reductionSuggestions.js";

const problems = [
  { key: "SAT3", name: "3SAT", complexityClass: ["npComplete"] },
  { key: "CLIQUE", name: "Clique", complexityClass: ["npComplete"] },
  { key: "TSP", name: "Traveling Salesperson", complexityClass: ["npHard", "apxComplete"] },
  { key: "SSSP", name: "Single Source Shortest Path", complexityClass: ["p"] },
  { key: "DFA", name: "DFA Acceptance", complexityClass: ["p"] },
  { key: "DEUTSCH", name: "Deutsch", complexityClass: ["eqp"] },
  { key: "NEW", name: "A New Problem", complexityClass: [] },
];
const names = (result) => result.options.map((o) => o.name);

describe("reductionSuggestions", () => {
  test("an NP-complete problem is not offered targets in P", () => {
    const result = reductionSuggestions(problems[0], problems);
    assert.deepEqual(names(result), [
      "A New Problem",
      "Clique",
      "Deutsch",
      "Traveling Salesperson",
    ]);
    assert.equal(result.hiddenCount, 2);
  });

  test("an NP-hard problem is not offered targets in P either", () => {
    const result = reductionSuggestions(problems[2], problems);
    assert.ok(!names(result).includes("Single Source Shortest Path"));
    assert.equal(result.hiddenCount, 2);
  });

  test("a problem in P is offered every other problem, NP-complete ones included", () => {
    const result = reductionSuggestions(problems[3], problems);
    assert.deepEqual(names(result), [
      "3SAT",
      "A New Problem",
      "Clique",
      "Deutsch",
      "DFA Acceptance",
      "Traveling Salesperson",
    ]);
    assert.equal(result.hiddenCount, 0);
  });

  test("a problem with no declared class is offered everything but itself", () => {
    const result = reductionSuggestions(problems[6], problems);
    assert.equal(result.options.length, problems.length - 1);
    assert.equal(result.hiddenCount, 0);
  });

  test("existing targets stay pickable and are marked", () => {
    const result = reductionSuggestions(problems[0], problems, new Set(["Clique"]));
    assert.deepEqual(
      result.options.filter((o) => o.existing).map((o) => o.key),
      ["CLIQUE"],
    );
  });

  test("never offers the problem itself", () => {
    assert.ok(!names(reductionSuggestions(problems[1], problems)).includes("Clique"));
  });
});

describe("complexity class helpers", () => {
  test("hard means NP-complete or NP-hard", () => {
    assert.equal(isHard(["npHard", "apxComplete"]), true);
    assert.equal(isHard(["np"]), false);
    assert.equal(isHard(undefined), false);
  });

  test("polynomial means in P", () => {
    assert.equal(isPolynomial(["p"]), true);
    assert.equal(isPolynomial(["np"]), false);
  });
});

describe("reductionTemplateUrl", () => {
  test("asks Redux's template endpoint, through the proxy, with the keys and the name", () => {
    const url = reductionTemplateUrl("SAT3", "CLIQUE", "3SAT to Clique");
    assert.equal(
      url,
      "/api/redux/ProblemTemplate/reduction?problemFrom=SAT3&problemTo=CLIQUE&reductionName=3SAT+to+Clique",
    );
  });

  test("a blank name falls back to From to To", () => {
    assert.match(reductionTemplateUrl("SAT3", "CLIQUE", "  "), /reductionName=SAT3\+to\+CLIQUE$/);
  });
});
