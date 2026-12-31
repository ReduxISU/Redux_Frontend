// tests/unit/maxKnapsackPacking.test.mjs
//
// ReduxISU/Redux#1059: Maximum-Value Knapsack on the Packing picture, from
// components/pictures/packingLayout.js: a value row with no line, its scale, its marks, and numbers
// too large for a browser to hold exactly.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  formatAmount,
  layoutPacking,
  rowSegments,
  valueMark,
} from "../../components/pictures/packingLayout.js";

const payload = (pairs, limit, rule = "maxValueKnapsack") => ({
  kind: "packing",
  rule,
  items: pairs.map(([size, value], i) => ({
    id: `I${i + 1}`,
    index: i + 1,
    label: `(${size},${value})`,
    size,
    value,
  })),
  containers: [{ id: "C1", label: "Knapsack", limit }],
  total: pairs.reduce((sum, [size]) => sum + size, 0),
});
const DEFAULT = [
  [10, 60],
  [20, 100],
  [30, 120],
];

describe("Maximum-Value Knapsack's layout", () => {
  test("has a Weight row held to W and a Value row with no line", () => {
    const { rows, items } = layoutPacking(payload(DEFAULT, 50));
    assert.deepEqual(
      rows.map(({ measure, kind, line, label, lineX }) => [measure, kind, line, label, lineX > 0]),
      [
        ["size", "limit", 50, "Weight", true],
        ["value", "most", null, "Value", false],
      ],
    );
    assert.deepEqual(
      items.map((item) => item.number),
      [1, 2, 3],
    );
  });

  test("a value never runs over, however much is in it", () => {
    const { rows, items } = layoutPacking(payload(DEFAULT, 50));
    const [weight, value] = rows.map((row) => rowSegments(row, items, [0, 0, 0]));
    assert.deepEqual(
      weight.map((piece) => piece.over),
      [false, false, true],
    );
    assert.ok(value.every((piece) => !piece.over && !piece.clipped));
  });

  test("is scaled to what can fit, not to a long list that can't", () => {
    const [, value] = layoutPacking(payload(Array(100).fill([10, 10]), 50)).rows;
    // At most 50 fits, out of 1000.
    assert.ok(value.domain >= 50 && value.domain < 100);
  });

  test("marks an amount along the track, its label inside it", () => {
    const [, row] = layoutPacking(payload(DEFAULT, 50)).rows;
    assert.equal(valueMark(row, 0, "best so far").x, 20);
    assert.ok(valueMark(row, 0, "best so far").labelX > 20);
    const mark = valueMark(row, 1e9, "at most");
    assert.equal(mark.x, row.trackEnd);
    assert.ok(mark.labelX < row.trackEnd);
  });

  test("an empty instance and items that weigh nothing still lay out", () => {
    for (const each of [
      payload([], 0),
      payload(
        [
          [0, 7],
          [0, 0],
        ],
        0,
      ),
    ]) {
      const layout = layoutPacking(each);
      assert.ok(layout.rows.every((row) => Number.isFinite(row.scale) && row.scale > 0));
    }
  });
});

test("a number a browser can't hold exactly is rounded and says so", () => {
  assert.equal(formatAmount(Number.MAX_SAFE_INTEGER), "9007199254740991");
  assert.equal(formatAmount(2 ** 63), "≈9.22e18");
  assert.equal(formatAmount(74.5), "74.5");
});
