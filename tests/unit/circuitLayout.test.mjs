// tests/unit/circuitLayout.test.mjs
//
// #338: the Boolean Circuit picture's layout. What makes a circuit readable is checked on many
// random ones: every wire ends at its own pin, none runs through a gate or an input, and two
// different wires never lie on each other.

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  GATE_HEIGHT,
  GATE_WIDTH,
  INPUT_HEIGHT,
  layoutCircuit,
  OUTPUT_KEY,
} from "../../components/pictures/circuitLayout.js";

const DEFAULT = {
  inputs: ["x1", "x2", "x3"],
  gates: [
    { name: "g1", op: "AND", in: ["x1", "x2"] },
    { name: "g2", op: "NOT", in: ["x3"] },
    { name: "g3", op: "OR", in: ["g1", "g2"] },
  ],
  output: "g3",
};

/** The straight runs of a path made of M, H and V. */
function runs(d) {
  const list = [];
  let x = 0;
  let y = 0;
  for (const [, command, args] of d.matchAll(/([MHV])([^MHV]*)/g)) {
    const numbers = args.trim().split(",").map(Number);
    const next = command === "M" ? numbers : command === "H" ? [numbers[0], y] : [x, numbers[0]];
    if (command !== "M") list.push({ x1: x, y1: y, x2: next[0], y2: next[1] });
    [x, y] = next;
  }
  return list;
}

/** Whether two parallel runs lie on each other for more than a point. */
function overlap(a, b) {
  const flat = (r) => Math.abs(r.y1 - r.y2) < 0.01;
  if (flat(a) !== flat(b)) return false;
  const [across, along] = flat(a) ? ["y", "x"] : ["x", "y"];
  if (Math.abs(a[`${across}1`] - b[`${across}1`]) > 1.6) return false;
  const span = (r) => [r[`${along}1`], r[`${along}2`]].sort((p, q) => p - q);
  const [a1, a2] = span(a);
  const [b1, b2] = span(b);
  return Math.min(a2, b2) - Math.max(a1, b1) > 0.5;
}

/** What is wrong with a layout, in words. */
function problems(payload, layout) {
  const found = [];
  const boxes = [...layout.nodes]
    .filter(([id]) => id !== OUTPUT_KEY)
    .map(([id, node]) => {
      const [w, h] =
        node.kind === "input"
          ? [node.width, INPUT_HEIGHT]
          : layout.down
            ? [GATE_HEIGHT, GATE_WIDTH]
            : [GATE_WIDTH, GATE_HEIGHT];
      return { id, x1: node.x - w / 2, x2: node.x + w / 2, y1: node.y - h / 2, y2: node.y + h / 2 };
    });
  const paths = layout.edges.map((edge) => ({ ...edge, runs: runs(edge.d) }));
  for (const edge of paths) {
    for (const r of edge.runs) {
      if (layout.down ? r.y2 < r.y1 - 0.01 : r.x2 < r.x1 - 0.01)
        found.push(`${edge.d} of ${edge.to} turns back`);
      for (const box of boxes) {
        if (box.id === edge.wire || box.id === edge.to) continue;
        const inX = Math.min(r.x1, r.x2) < box.x2 - 0.5 && Math.max(r.x1, r.x2) > box.x1 + 0.5;
        const inY = Math.min(r.y1, r.y2) < box.y2 + 1 && Math.max(r.y1, r.y2) > box.y1 - 1;
        if (inX && inY) found.push(`${edge.wire} to ${edge.to} runs through ${box.id}`);
      }
    }
  }
  paths.forEach((a, i) => {
    for (const b of paths.slice(i + 1)) {
      if (a.wire === b.wire) continue;
      if (a.runs.some((r) => b.runs.some((s) => overlap(r, s)))) {
        found.push(`${a.wire} to ${a.to} lies on ${b.wire} to ${b.to}`);
      }
    }
  });
  boxes.forEach((a, i) => {
    for (const b of boxes.slice(i + 1)) {
      if (a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2)
        found.push(`${a.id} on ${b.id}`);
    }
  });
  const pins = payload.gates.reduce((sum, gate) => sum + gate.in.length, 1);
  if (layout.edges.length !== pins) found.push(`${layout.edges.length} connections, not ${pins}`);
  for (const { x1, x2, y1, y2, id } of boxes) {
    const inside =
      x1 >= layout.minX &&
      y1 >= layout.minY &&
      x2 <= layout.minX + layout.width &&
      y2 <= layout.minY + layout.height;
    if (!inside) found.push(`${id} is outside the drawing`);
  }
  return found;
}

/** A small repeatable random number generator. */
function seeded(seed) {
  let state = seed;
  return (below) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * below);
  };
}

function randomCircuit(random) {
  const inputs = Array.from({ length: 1 + random(6) }, (_, i) => `x${i + 1}`);
  const wires = [...inputs];
  const gates = [];
  for (let g = 1 + random(16); g > 0; g -= 1) {
    const op = ["AND", "OR", "NOT"][random(3)];
    const read = Array.from({ length: op === "NOT" ? 1 : 2 }, () => wires[random(wires.length)]);
    const name = `g${gates.length + 1}`;
    gates.push({ name, op, in: read });
    wires.push(name);
  }
  return { inputs, gates, output: wires[random(4) ? wires.length - 1 : random(wires.length)] };
}

test("the default circuit reads left to right, and top to bottom fits a phone", () => {
  const layout = layoutCircuit(DEFAULT);
  const x = (id) => layout.nodes.get(id).x;
  assert.ok(x("x1") < x("g1") && x("g1") === x("g2") && x("g2") < x("g3"));
  assert.ok(x("g3") < x(OUTPUT_KEY));
  assert.deepEqual(problems(DEFAULT, layout), []);
  const down = layoutCircuit(DEFAULT, true);
  assert.deepEqual(problems(DEFAULT, down), []);
  assert.ok(down.width <= 236, `${down.width} is wider than the box on a 320 px phone`);
});

test("a wire that skips a column passes beside the gates there", () => {
  const payload = {
    inputs: ["a", "b", "c"],
    gates: [
      { name: "n", op: "NOT", in: ["b"] },
      { name: "m", op: "AND", in: ["n", "c"] },
      { name: "y", op: "AND", in: ["b", "m"] },
    ],
    output: "y",
  };
  const layout = layoutCircuit(payload);
  assert.deepEqual(problems(payload, layout), []);
  assert.ok(layout.dots.some((dot) => dot.wire === "b"));
});

test("a wire split in two has a dot, and one that only turns has none", () => {
  assert.deepEqual(layoutCircuit(DEFAULT).dots, []);
  const twice = { inputs: ["a"], gates: [{ name: "g", op: "AND", in: ["a", "a"] }], output: "g" };
  const layout = layoutCircuit(twice);
  assert.deepEqual(problems(twice, layout), []);
  assert.equal(layout.dots.length, 1);
});

test("a wire that can be straight has no step in it", () => {
  // The design mockup's circuit: x1 passes over two gates, and x2 feeds a NOT.
  const payload = {
    inputs: ["x1", "x2", "x3"],
    gates: [
      { name: "n2", op: "NOT", in: ["x2"] },
      { name: "a1", op: "AND", in: ["n2", "x3"] },
      { name: "y", op: "AND", in: ["x1", "a1"] },
    ],
    output: "y",
  };
  const layout = layoutCircuit(payload);
  assert.deepEqual(problems(payload, layout), []);
  const intoNot = layout.edges.find((edge) => edge.id === "n2.1");
  assert.ok(!intoNot.d.includes("V"), intoNot.d);
});

test("no gates, an input as the output, and an empty payload all lay out", () => {
  const bare = { inputs: ["x1"], gates: [], output: "x1" };
  assert.deepEqual(problems(bare, layoutCircuit(bare)), []);
  assert.equal(layoutCircuit(null).edges.length, 0);
});

test("2,000 random circuits: no wire through a gate, and none on another", () => {
  const random = seeded(338);
  for (let round = 0; round < 2000; round += 1) {
    const payload = randomCircuit(random);
    for (const down of [false, true]) {
      const found = problems(payload, layoutCircuit(payload, down));
      assert.deepEqual(found, [], JSON.stringify(payload));
    }
  }
});
