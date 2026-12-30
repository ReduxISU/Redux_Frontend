// tests/unit/changeMakingPacking.test.mjs
//
// ReduxISU/Redux#1014: Change-Making on the Packing picture, from components/pictures/packingLayout.js:
// its two rows, a piece per coin used, and the table of the fewest coins for each amount.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  changeSegments,
  layoutPacking,
  tableCell,
} from "../../components/pictures/packingLayout.js";

const payload = (target, limit, amounts) => ({
  kind: "packing",
  rule: "changeMaking",
  items: [1, 4, 6].map((size, i) => ({ id: `I${i + 1}`, label: String(size), size })),
  containers: [
    { id: "C1", label: "Amount", target, measure: "amount" },
    { id: "C2", label: "Coins", limit, measure: "count" },
  ],
  total: target,
  ...(amounts ? { table: { amounts } } : {}),
});

describe("Change-Making's layout", () => {
  test("has an Amount row held to X and a Coins row held to K", () => {
    const { rows } = layoutPacking(payload(9, 3, 10));
    assert.deepEqual(
      rows.map(({ measure, kind, line, lineLabel, sub }) => [measure, kind, line, lineLabel, sub]),
      [
        ["size", "target", 9, "X = 9", "exactly 9"],
        ["count", "limit", 3, "K = 3", "at most 3"],
      ],
    );
  });

  test("draws a piece per coin, as long as its value or as every other", () => {
    const { rows, items } = layoutPacking(payload(9, 3, 10));
    const [amount, coins] = rows.map((row) => changeSegments(row, items, [1, 2, 0]));
    assert.deepEqual(
      amount.map((piece) => piece.key),
      ["I1-0", "I2-0", "I2-1"],
    );
    assert.ok(Math.abs(amount[1].width / amount[0].width - 4) < 0.05);
    assert.ok(Math.abs(coins[1].width - coins[0].width) < 0.05);
    assert.ok(coins.every((piece) => !piece.over));
  });

  test("marks the coins past K", () => {
    const { rows, items } = layoutPacking(payload(9, 2, 10));
    assert.deepEqual(
      changeSegments(rows[1], items, [1, 2, 0]).map((piece) => piece.over),
      [false, false, true],
    );
  });

  test("draws many coins as one piece per value", () => {
    const { rows, items } = layoutPacking(payload(100000, 90000));
    assert.deepEqual(
      changeSegments(rows[0], items, [40000, 15000, 0]).map((piece) => piece.text),
      ["1 ×40,000", "4 ×15,000"],
    );
  });

  test("has a cell per amount, and no table without one in the payload", () => {
    assert.equal(layoutPacking(payload(9, 3, 10)).table.cells.length, 10);
    assert.equal(layoutPacking(payload(100000, 3)).table, null);
  });
});

test("a table cell shows what its amount is to the step", () => {
  const table = { best: [0, 1, "inf", null], cur: 1, reads: [0, 2], pick: 0, path: [3] };
  assert.deepEqual(tableCell(table, 0, false), { state: "Background", read: "pick", text: "0" });
  assert.deepEqual(tableCell(table, 1, false), {
    state: "ElementHighlight",
    read: null,
    text: "1",
  });
  assert.deepEqual(tableCell(table, 2, false), { state: "Background", read: "read", text: "∞" });
  assert.deepEqual(tableCell(table, 3, false), { state: "Committed", read: null, text: "" });
  assert.equal(tableCell(table, 3, true).state, "Solution");
  assert.equal(tableCell({ best: ["inf"], bad: 0 }, 0, false).state, "Rejected");
  assert.deepEqual(tableCell(null, 0, false), { state: "Background", read: null, text: "" });
});
