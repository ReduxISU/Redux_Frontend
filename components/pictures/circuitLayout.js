// components/pictures/circuitLayout.js
//
// #338: where the Boolean Circuit picture puts everything. A pure function of the payload and of
// which way the circuit runs: no randomness, no DOM, no React, so an instance always lands in the
// same place and nothing moves while the steps play. From Redux's design mockup
// (Documentation/Visualizations/mockups/circuitgrammar.js): inputs in a column on the left, each
// gate in the column after the last wire it reads, the output on the right, and in the gap before
// a column one lane per wire, so two wires never share a leg.
//
// Two things the mockup didn't do. A wire that skips columns gets a row of its own in each one it
// passes, so it never runs through a gate that stands in its way. And where one wire splits there
// is a dot, so a split can't be mistaken for two wires crossing.
//
// `down` turns the circuit to run from top to bottom, for a box too narrow for it lying down (a
// phone), so its text keeps its own size there. The layout is worked out the same way, with x
// along the circuit and y across it, and turned at the end; a gate's name and operator then stand
// on two lines beside it.

/** A gate's box, the text sizes, and a character's width at each (the monospace font's 0.62 em). */
export const GATE_WIDTH = 46;
export const GATE_HEIGHT = 36;
export const INPUT_HEIGHT = 28;
export const LABEL_SIZE = 11;
export const INPUT_SIZE = 12.5;
export const VALUE_SIZE = 12;
/** The distance between the two lines of a gate's label when the circuit runs down. */
export const LABEL_LEADING = 12;
const CHAR = 0.62;

/** Two horizontal runs closer than this would read as one line. */
const TOO_CLOSE = 5;
const PAD = 10;
/** Each round leaves about a quarter of a step; after six none shows. */
const SETTLE_ROUNDS = 6;
/** Between columns: room for the value written at each output, the lanes, and room to go in. */
const VALUE_ROOM = 20;
const LANE = 8;
const ENTRY_ROOM = 10;
/** How far a wire may arrive from its place to keep clear of another, nearest first. */
const NUDGES = [3, -3, 5, -5, 7, -7, 9, -9];

const textWidth = (text, size) => String(text).length * size * CHAR;

/** The room between a gate and the label beside it. */
export const LABEL_GAP = 5;

const labelWidth = (gate, down) =>
  Math.max(...gateLabel(gate, down).map((line) => textWidth(line, LABEL_SIZE)));

/** The key of the output's end, which is no wire's name (a name has no spaces). */
export const OUTPUT_KEY = "the output";

/** A gate's label: over it on one line, or beside it on two when the circuit runs down. */
export function gateLabel(gate, down) {
  return down ? [gate.name, gate.op] : [`${gate.name} · ${gate.op}`];
}

/**
 * The y of each item of a column: as near as it can be to the y it wants, in order, keeping the
 * room each needs above and below (a least-squares fit, by pooling neighbours that collide).
 */
function placeColumn(items) {
  const offsets = [];
  items.forEach((item, i) => {
    offsets.push(i ? offsets[i - 1] + items[i - 1].down + item.up : 0);
  });
  const pools = [];
  items.forEach((item, i) => {
    let pool = { sum: item.wants - offsets[i], count: 1 };
    while (pools.length && pools.at(-1).sum / pools.at(-1).count > pool.sum / pool.count) {
      const before = pools.pop();
      pool = { sum: before.sum + pool.sum, count: before.count + pool.count };
    }
    pools.push(pool);
  });
  let i = 0;
  for (const { sum, count } of pools) {
    for (let k = 0; k < count; k += 1, i += 1) items[i].y = sum / count + offsets[i];
  }
}

/**
 * The order of a gap's lanes, left to right. A wire that leaves at the height another arrives at
 * has to turn first, or the two would overlap; otherwise from the top wire down.
 */
function laneOrder(wires) {
  const left = [...wires].sort((a, b) => a.from - b.from);
  const order = [];
  while (left.length) {
    const free = left.findIndex((wire) =>
      left.every(
        (other) =>
          other === wire || !wire.to.some((end) => Math.abs(end.y - other.from) < TOO_CLOSE),
      ),
    );
    order.push(...left.splice(Math.max(free, 0), 1));
  }
  return order;
}

/**
 * @param {Object} payload The Boolean Circuit payload: `inputs`, `gates` ({name, op, in}, each
 *   after the wires it reads) and `output`.
 * @param {boolean} [down] Whether the circuit runs from top to bottom instead of left to right.
 */
export function layoutCircuit(payload, down = false) {
  // Placed a few times over: each time an input stands level with what the last one led it to, so
  // a wire that could be straight has no small step in it.
  let placed = place(payload, down, null);
  for (let round = 0; round < SETTLE_ROUNDS; round += 1) {
    const heights = new Map();
    for (const [wire, ends] of placed.firstEnds) {
      heights.set(wire, ends.reduce((sum, end) => sum + end.y, 0) / ends.length);
    }
    placed = place(payload, down, heights);
  }
  const { firstEnds: _firstEnds, ...layout } = placed;
  return down ? turned(layout) : layout;
}

/** A layout with its two axes swapped. */
function turned(layout) {
  const nodes = new Map(
    [...layout.nodes].map(([id, node]) => [id, { ...node, x: node.y, y: node.x }]),
  );
  const swap = { H: "V", V: "H" };
  const edges = layout.edges.map((edge) => ({
    ...edge,
    d: edge.d
      .replace(/^M([^,]+),(\S+)/, "M$2,$1")
      .replace(/ ([HV])/g, (_, command) => ` ${swap[command]}`),
  }));
  return {
    ...layout,
    nodes,
    edges,
    dots: layout.dots.map((dot) => ({ ...dot, x: dot.y, y: dot.x })),
    minX: layout.minY,
    minY: layout.minX,
    width: layout.height,
    height: layout.width,
  };
}

function place(payload, down, heights) {
  const inputs = Array.isArray(payload?.inputs) ? payload.inputs : [];
  const gates = Array.isArray(payload?.gates) ? payload.gates : [];
  const output = payload?.output;

  // Columns: an input is in column 0, a gate one past the last wire it reads.
  const depth = new Map(inputs.map((name) => [name, 0]));
  for (const gate of gates) {
    depth.set(gate.name, 1 + Math.max(...gate.in.map((wire) => depth.get(wire) ?? 0)));
  }
  const last = Math.max(0, ...depth.values()) + 1;
  const columns = Array.from({ length: last + 1 }, () => []);
  for (const name of inputs) {
    const width = Math.max(34, textWidth(name, INPUT_SIZE) + 14);
    const room = down ? { up: width / 2 + 6, down: width / 2 + 6 } : { up: 22, down: 20 };
    columns[0].push({ key: name, kind: "input", width, ...room });
  }
  for (const gate of gates) {
    columns[depth.get(gate.name)].push({
      key: gate.name,
      kind: "gate",
      gate,
      up: GATE_HEIGHT / 2 + (down ? 6 : 20),
      down: GATE_HEIGHT / 2 + (down ? LABEL_GAP + labelWidth(gate, down) + 4 : 8),
    });
  }
  if (depth.has(output)) {
    columns[last].push({
      key: OUTPUT_KEY,
      kind: "output",
      up: down ? 22 : 12,
      down: down ? 22 : 12,
    });
  }

  // Each wire's row in the columns it passes on the way to its furthest reader.
  const reach = new Map(depth.has(output) ? [[output, last]] : []);
  for (const gate of gates) {
    for (const wire of gate.in) {
      reach.set(wire, Math.max(reach.get(wire) ?? 0, depth.get(gate.name)));
    }
  }
  for (const [wire, end] of reach) {
    for (let d = depth.get(wire) + 1; d < end; d += 1) {
      columns[d].push({ key: wire, kind: "pass", up: 11, down: 11 });
    }
  }

  const sourcesOf = (item) =>
    item.kind === "gate" ? item.gate.in : [item.kind === "output" ? output : item.key];
  const widthOf = (item) => {
    if (item.kind === "input") return down ? INPUT_HEIGHT : item.width;
    if (item.kind === "output") return down ? 26 : 16 + textWidth("output", LABEL_SIZE);
    if (item.kind === "pass") return 0;
    return down ? GATE_WIDTH : Math.max(GATE_WIDTH, labelWidth(item.gate, down));
  };

  const nodes = new Map();
  const dots = [];
  const firstEnds = new Map();
  const segments = columns.map(() => new Map());
  let row = new Map();
  let x = 0;
  columns.forEach((column, d) => {
    const width = Math.max(0, ...column.map(widthOf));
    if (d === 0) {
      let y = 0;
      column.forEach((item, i) => {
        if (i) y += column[i - 1].down + item.up;
        item.wants = heights?.get(item.key) ?? y;
      });
      placeColumn(column);
    } else {
      for (const item of column) {
        const ys = sourcesOf(item).map((wire) => row.get(wire));
        item.wants = ys.reduce((sum, y) => sum + y, 0) / ys.length;
      }
      column.sort((a, b) => a.wants - b.wants);
      placeColumn(column);

      // Where each wire arrives: a gate's upper pin takes the upper of its two wires.
      const arriving = new Map();
      const arrive = (wire, end) => {
        if (!arriving.has(wire)) arriving.set(wire, { wire, from: row.get(wire), to: [] });
        arriving.get(wire).to.push(end);
        return end;
      };
      for (const item of column) {
        if (item.kind !== "gate") {
          item.end = arrive(sourcesOf(item)[0], { y: item.y });
          continue;
        }
        const count = item.gate.in.length;
        item.pins = item.gate.in
          .map((wire, k) => ({ wire, pin: k + 1 }))
          .sort((a, b) => row.get(a.wire) - row.get(b.wire) || a.pin - b.pin)
          .map(({ wire, pin }, k) => ({
            pin,
            end: arrive(wire, {
              y: item.y - GATE_HEIGHT / 2 + (GATE_HEIGHT * (k + 1)) / (count + 1),
              middle: item.y,
            }),
          }));
      }
      const turning = laneOrder(
        [...arriving.values()].filter((wire) =>
          wire.to.some((end) => Math.abs(end.y - wire.from) > 0.01),
        ),
      );
      // Wires that swap heights can't both turn first: the later one arrives a little to the side.
      const ends = [...arriving.values()].flatMap((wire) => wire.to);
      turning.forEach((wire, i) => {
        const rest = [...arriving.values()].filter(
          (other) => !turning.slice(0, i + 1).includes(other),
        );
        const clear = (y) => rest.every((other) => Math.abs(y - other.from) >= TOO_CLOSE);
        for (const end of wire.to) {
          if (clear(end.y)) continue;
          const nudge = NUDGES.find(
            (by) =>
              clear(end.y + by) &&
              Math.abs(end.y + by - (end.middle ?? end.y)) < GATE_HEIGHT / 2 - 3 &&
              ends.every((other) => other === end || Math.abs(other.y - end.y - by) >= TOO_CLOSE),
          );
          end.y += nudge ?? 0;
        }
      });
      const start = x + VALUE_ROOM;
      turning.forEach((wire, i) => {
        wire.lane = start + i * LANE;
      });
      x = start + Math.max(0, turning.length - 1) * LANE + ENTRY_ROOM;

      for (const wire of arriving.values()) {
        segments[d].set(wire.wire, wire);
        if (d === 1) firstEnds.set(wire.wire, wire.to);
        const ys = [...new Set(wire.to.map((end) => end.y))];
        if (wire.lane === undefined) continue;
        const all = [...ys, wire.from];
        const [top, bottom] = [Math.min(...all), Math.max(...all)];
        for (const y of new Set(all)) {
          const ways =
            (y === wire.from ? 1 : 0) + (ys.includes(y) ? 1 : 0) + (y > top) + (y < bottom);
          if (ways > 2) dots.push({ wire: wire.wire, x: wire.lane, y });
        }
      }
    }

    row = new Map();
    for (const item of column) {
      const middle = x + width / 2;
      if (item.kind === "pass") {
        item.y = item.end.y;
        row.set(item.key, item.y);
      } else if (item.kind === "input") {
        const w = widthOf(item);
        nodes.set(item.key, { ...item, x: middle, outX: middle + w / 2 });
        row.set(item.key, item.y);
      } else if (item.kind === "gate") {
        const left = middle - GATE_WIDTH / 2;
        const { op } = item.gate;
        nodes.set(item.key, {
          ...item,
          x: middle,
          left,
          pinX: op === "OR" ? left + 6 : left,
          outX: op === "NOT" ? left + 42 : op === "AND" ? left + 41 : left + GATE_WIDTH,
          column: d,
        });
        row.set(item.key, item.y);
      } else {
        nodes.set(item.key, { ...item, y: item.end.y, x: x + 10, pinX: x + 10, column: d });
      }
    }
    x += width;
  });

  // One path per connection, from the wire's start to the pin, so the paths of one wire lie on
  // each other (dashes too) as far as they run together.
  const pathOf = (wire, to, end) => {
    const from = nodes.get(wire);
    let y = from.y;
    let d = `M${from.outX},${y}`;
    for (let at = depth.get(wire) + 1; at <= to.column; at += 1) {
      const segment = segments[at].get(wire);
      const next =
        at === to.column
          ? end.y
          : columns[at].find((item) => item.kind === "pass" && item.key === wire).y;
      if (Math.abs(next - y) > 0.01) d += ` H${segment.lane} V${next}`;
      y = next;
    }
    return `${d} H${to.pinX}`;
  };
  const edges = [];
  for (const gate of gates) {
    const node = nodes.get(gate.name);
    for (const { pin, end } of node.pins) {
      const wire = gate.in[pin - 1];
      edges.push({ id: `${gate.name}.${pin}`, wire, to: gate.name, d: pathOf(wire, node, end) });
    }
  }
  const out = nodes.get(OUTPUT_KEY);
  if (out) {
    edges.push({ id: null, wire: output, to: OUTPUT_KEY, d: pathOf(output, out, out.end) });
  }

  const items = columns.flat();
  const top = Math.min(0, ...items.map((item) => item.y - item.up));
  const bottom = Math.max(0, ...items.map((item) => item.y + item.down));
  return {
    down,
    firstEnds,
    nodes,
    edges,
    dots,
    minX: -PAD,
    minY: top - PAD,
    width: x + 2 * PAD,
    height: bottom - top + 2 * PAD,
  };
}
