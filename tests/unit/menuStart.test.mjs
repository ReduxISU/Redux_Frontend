// tests/unit/menuStart.test.mjs
//
// #359: lib/menuStart.js's menuStartIndex(), the item the Algorithm and Visualization Type menus
// open on: the linked one, else the backend's declared default, else the first.

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { menuStartIndex } from "../../lib/menuStart.js";

// Max Cut's pictures in the backend's alphabetical order: the QAOA circuit sorts first.
const pictures = [{ name: "Max Cut QAOA Quantum Circuit (D3)" }, { name: "Max Cut Visualization" }];

describe("menuStartIndex", () => {
  test("opens on the declared default, not the first in the list", () => {
    assert.equal(menuStartIndex(pictures, undefined, "Max Cut Visualization"), 1);
  });

  test("a link's choice wins over the declared default", () => {
    assert.equal(
      menuStartIndex(pictures, "Max Cut QAOA Quantum Circuit (D3)", "Max Cut Visualization"),
      0,
    );
  });

  test("a link naming nothing on the menu falls back to the declared default", () => {
    assert.equal(menuStartIndex(pictures, "Gone Visualization", "Max Cut Visualization"), 1);
  });

  test("a declared default the menu doesn't list (one this frontend can't draw) falls back to the first", () => {
    assert.equal(menuStartIndex(pictures, undefined, "Max Cut Table Visualization"), 0);
  });

  test("no link and no declared default opens on the first", () => {
    assert.equal(menuStartIndex(pictures, undefined, null), 0);
    assert.equal(menuStartIndex(pictures, "", ""), 0);
  });

  test("an empty menu opens on 0", () => {
    assert.equal(menuStartIndex([], "Anything", "Anything"), 0);
  });

  test("ignores a link value that is not a string (a repeated ?viz= is an array)", () => {
    assert.equal(menuStartIndex(pictures, ["a", "b"], "Max Cut Visualization"), 1);
  });
});
