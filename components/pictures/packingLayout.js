// components/pictures/packingLayout.js
//
// #207: where the Packing picture puts its pieces. A pure function of the payload: no
// randomness, no DOM, no React, so the same instance always lands in the same place, before Run
// and at every step. Ported from Redux's design mockup (Documentation/Visualizations/mockups/
// packing.js, `draw()` and `rowsFor()`), not from its parser or solvers.
//
// Items sit in a pool at the top, as tiles that wrap. Below, each container's lines are drawn
// as rows to scale: a track the items fill left to right, and a dashed line at the number the
// total is held to. A container gets one row per line it has: a target (Partition's half,
// Subset Sum's T), a limit (Knapsack's W, Bin Packing's C) or a goal on the values (Knapsack's
// V), so the knapsack has a Weight row and a Value row. Partition's two sides and Bin Packing's
// bins share one scale, so equal totals are equal lengths. A row's scale covers everything a
// run can put in it (the total of the instance) unless that would squash its line into a
// corner; then it stops a little past the line, and anything longer is cut at the track's end.
//
// The rows' label, the total read out and the line's label are on three lines (over the track,
// at its right end, and under it), so no text can meet another however long the numbers get.
// Partition also gets a balance beam under its sides that tips toward the heavier one.
//
// The drawing is as wide as the box it is drawn in (`width`), between MIN_WIDTH and WIDTH, so on
// a phone it is drawn at its own size, not shrunk to fit: the tracks get shorter, the tiles wrap
// sooner, a heading too long for the line wraps, and when a row's label and its total can't
// share a line the rows put the label's note (`needs 5`, `holds 10`) on a line of its own.
//
// Change-Making (Redux#1014) reuses its items: each coin is one tile with a count badge, a row
// draws a piece per coin used, and the solver's table (the fewest coins for each amount) is a
// strip of cells under the rows, ten amounts to a line, so a line is a decade (five on the
// narrowest phones).
//
// Maximum-Value Knapsack (Redux#1059) has the knapsack's two rows, but its Value row (kind
// "most") has no line to reach: it shows what the set being looked at is worth, in front of a bar
// for the best set so far, and Branch and Bound's bound as a mark with its label over the track.
// Its numbers can be 64-bit; one past what a browser holds exactly is written rounded (≈9.22e18).

/** The drawing's width at most (and before the box is measured), at least, and its margin. */
export const WIDTH = 480;
export const MIN_WIDTH = 240;
const PAD = 20;

/** The tracks' left end. */
const TRACK_X = PAD;

/** An item tile's height, the gap between tiles, and a character's width at the tile's size. */
const TILE_HEIGHT = 30;
const TILE_GAP = 8;
const TILE_CHAR = 8.4;

/** An item's number on its tile (#1), and a "most" row's labels: their text size. */
export const NUMBER_SIZE = 11.5;
export const MARK_SIZE = 12;

/** A row: its label line, the track, and the line's label under it. */
const ROW_HEIGHT = 84;
export const TRACK_HEIGHT = 30;

/** How much lower a row's track sits when its note has a line of its own. */
const NOTE_LINE = 18;

/** The headings' size and letter spacing (em), and how far apart a wrapped heading's lines are. */
export const HEADING_SIZE = 11.5;
export const HEADING_SPACING = 0.08;
export const HEADING_LINE = 16;

/** A row's scale stops this far past its line when the instance's total would squash it. */
const SQUASH = 2.5;
const PAST_LINE = 1.25;

/** Change-Making: the gap a tile leaves for its count badge, and the most pieces a row draws one per coin. */
const BADGE_GAP = 22;
const MOST_PIECES = 24;

/** Change-Making's table: the narrowest cell its text fits in, a cell's height, and the gap between cells. */
const MIN_CELL_WIDTH = 24;
const CELL_HEIGHT = 36;
const CELL_GAP = 3;

/** How much lower a "most" row's track sits, for the bound's label over it. */
const BOUND_LINE = 18;

/** Partition's balance beam: its half-length and how far it tips at most, in degrees. */
const BEAM = 120;
const MAX_TILT = 14;

function round(value) {
  return Math.round(value * 10) / 10;
}

/**
 * A number as the picture writes it: whole, or to two places (Partition's half can end in .5).
 * One too large for a browser to hold exactly is rounded and says so.
 */
export function formatAmount(value) {
  if (Math.abs(value) > Number.MAX_SAFE_INTEGER) {
    return `≈${value.toExponential(2).replace("e+", "e")}`;
  }
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
}

/** About how wide `text` is at the picture's monospace sizes, in drawing units. */
export function textWidth(text, size = 12.5) {
  return String(text).length * size * 0.62;
}

/**
 * A heading broken into lines no wider than `room`: at its commas when it can (so "AT MOST 3"
 * stays together), else at spaces; a longer word stays whole.
 */
function wrapHeading(text, room) {
  const width = (line) => line.length * HEADING_SIZE * (0.62 + HEADING_SPACING);
  const lines = [];
  const add = (piece) => {
    const last = lines.at(-1);
    if (last !== undefined && width(`${last} ${piece}`) <= room) {
      lines[lines.length - 1] = `${last} ${piece}`;
    } else {
      lines.push(piece);
    }
  };
  for (const phrase of text.split(/(?<=,) /)) {
    if (width(phrase) <= room) add(phrase);
    else for (const word of phrase.split(" ")) add(word);
  }
  return lines;
}

/**
 * The rows a container is drawn as, one per line it has.
 * (A "most" row, Maximum-Value Knapsack's value, has no line.)
 * @returns {Array<{measure: "size"|"value"|"count", kind: "target"|"limit"|"atLeast"|"most", line: number|null,
 *   label: string, sub: string, lineLabel: string}>}
 */
function containerRows(container, rule, split) {
  const rows = [];
  const name = String(container.label ?? container.id);
  const target = typeof container.target === "number" ? container.target : null;
  const limit = typeof container.limit === "number" ? container.limit : null;
  const atLeast = typeof container.atLeast === "number" ? container.atLeast : null;
  if (rule === "changeMaking") {
    // Two lines on the same change: what its coins add up to, and how many there are.
    const counted = container.measure === "count";
    const line = (counted ? limit : target) ?? 0;
    rows.push({
      measure: counted ? "count" : "size",
      kind: counted ? "limit" : "target",
      line,
      label: name,
      sub: `${counted ? "at most" : "exactly"} ${formatAmount(line)}`,
      lineLabel: `${counted ? "K" : "X"} = ${formatAmount(line)}`,
    });
    return rows;
  }
  if (target !== null) {
    const symbol = rule === "partition" ? "half" : "T";
    rows.push({
      measure: "size",
      kind: "target",
      line: target,
      label: name,
      sub: `needs ${formatAmount(target)}`,
      lineLabel: `${symbol} = ${formatAmount(target)}`,
    });
  }
  if (limit !== null) {
    const symbol = rule === "binPacking" ? "C" : "W";
    rows.push({
      measure: "size",
      kind: "limit",
      line: limit,
      label: split ? "Weight" : name,
      sub:
        rule === "binPacking" ? `holds ${formatAmount(limit)}` : `at most ${formatAmount(limit)}`,
      lineLabel: `${symbol} = ${formatAmount(limit)}`,
    });
  }
  if (atLeast !== null) {
    rows.push({
      measure: "value",
      kind: "atLeast",
      line: atLeast,
      label: split ? "Value" : name,
      sub: `at least ${formatAmount(atLeast)}`,
      lineLabel: `V = ${formatAmount(atLeast)}`,
    });
  }
  if (rule === "maxValueKnapsack") {
    rows.push({
      measure: "value",
      kind: "most",
      line: null,
      label: "Value",
      sub: "as much as fits",
      lineLabel: "",
    });
  }
  return rows;
}

/**
 * The most a set within `limit` could be worth if the last item could be cut (the fractional
 * bound): no set that fits is worth more.
 */
function mostReachable(items, limit) {
  let room = limit;
  let most = 0;
  const density = (item) => (item.size > 0 ? item.value / item.size : Number.POSITIVE_INFINITY);
  for (const item of items
    .filter((each) => each.value > 0 && each.size <= limit)
    .sort((a, b) => density(b) - density(a))) {
    const part = item.size > room ? room / item.size : 1;
    most += part * item.value;
    room -= part * item.size;
  }
  return most;
}

/** The heading over the containers, in the instance's own terms. */
function containersHeading(payload, containers) {
  const rule = payload?.rule;
  if (rule === "binPacking") {
    const capacity = containers[0]?.limit;
    const bins = typeof payload.maxBins === "number" ? payload.maxBins : containers.length;
    return typeof capacity === "number"
      ? `BINS · CAPACITY ${formatAmount(capacity)}, AT MOST ${bins}`
      : "BINS";
  }
  if (rule === "knapsack" || rule === "maxValueKnapsack") return "THE KNAPSACK";
  if (rule === "partition") return "TWO SIDES THAT MUST MATCH";
  if (rule === "subsetSum") return "CHOSEN ITEMS";
  if (rule === "changeMaking") return "THE CHANGE";
  return "CONTAINERS";
}

/**
 * The Packing picture's layout.
 *
 * @param {Object} payload The Packing payload.
 * @param {number} [width] The width of the box it is drawn in, in CSS px (WIDTH until measured);
 *   the drawing takes it, kept between MIN_WIDTH and WIDTH.
 * @returns {{minX: number, minY: number, width: number, height: number, rule: string,
 *   grouped: boolean, poolHeading: string[], containersHeading: string[], containersY: number,
 *   noteBelow: boolean,
 *   items: Array<{id: string, index: number, label: string, size: number, value: number|null,
 *     number: number|null, x: number, y: number, width: number, height: number}>,
 *   containers: Array<{id: string, index: number, label: string}>,
 *   rows: Array<{key: string, container: string, containerIndex: number, measure: string,
 *     kind: string, line: number|null, label: string, sub: string, lineLabel: string, y: number,
 *     noteY: number|null, trackY: number, trackWidth: number, trackEnd: number, scale: number,
 *     domain: number, lineX: number|null, lineLabelX: number|null}>,
 *   beam: {x: number, y: number, half: number}|null,
 *   table: {heading: string[], y: number, cells: Array<{amount: number, x: number, y: number,
 *     width: number, height: number}>}|null, trackX: number, trackEnd: number}}
 */
export function layoutPacking(payload, width = WIDTH) {
  const drawingWidth = Math.round(Math.min(WIDTH, Math.max(MIN_WIDTH, width || WIDTH)));
  const trackWidth = drawingWidth - 2 * PAD;
  const rule = typeof payload?.rule === "string" ? payload.rule : "";
  const items = (Array.isArray(payload?.items) ? payload.items : [])
    .filter((item) => typeof item?.id === "string")
    .map((item, index) => ({
      id: item.id,
      index,
      label: String(item.label ?? item.size ?? item.id),
      size: typeof item.size === "number" ? item.size : 0,
      value: typeof item.value === "number" ? item.value : null,
      // Maximum-Value Knapsack's certificate names items by number, so their tiles show it.
      number: typeof item.index === "number" ? item.index : null,
    }));
  const containers = (Array.isArray(payload?.containers) ? payload.containers : [])
    .filter((container) => typeof container?.id === "string")
    .map((container, index) => ({ ...container, index }));
  // Partition's sides and Bin Packing's bins take group colors (from `assign`, an annotation).
  const grouped = rule === "partition" || rule === "binPacking";

  // The headings, wrapped to the drawing's width.
  const change = rule === "changeMaking";
  const poolHeading = wrapHeading(
    rule === "knapsack" || rule === "maxValueKnapsack"
      ? "ITEMS · (WEIGHT, VALUE)"
      : change
        ? "COINS · EACH CAN BE USED AGAIN AND AGAIN"
        : "ITEMS",
    trackWidth,
  );
  const heading = wrapHeading(containersHeading(payload, containers), trackWidth);

  // The pool: tiles left to right, wrapping at the drawing's edge.
  const poolTop = 36 + (poolHeading.length - 1) * HEADING_LINE + (change ? 6 : 0);
  const tileGap = change ? BADGE_GAP : TILE_GAP;
  let x = PAD;
  let y = poolTop;
  const tiles = items.map((item) => {
    const numberWidth =
      item.number === null ? 0 : Math.ceil(textWidth(`#${item.number}`, NUMBER_SIZE)) + 6;
    const widthOf = (label) => Math.max(38, Math.ceil(label.length * TILE_CHAR + 20)) + numberWidth;
    // A pair of 64-bit numbers can be longer than the drawing is wide; then it is rounded.
    const text =
      item.value !== null && widthOf(item.label) > trackWidth
        ? `(${formatAmount(item.size)},${formatAmount(item.value)})`
        : item.label;
    const width = widthOf(text);
    if (x > PAD && x + width > drawingWidth - PAD) {
      x = PAD;
      y += TILE_HEIGHT + (change ? 16 : TILE_GAP);
    }
    const tile = { ...item, text, numberWidth, x, y, width, height: TILE_HEIGHT };
    x += width + tileGap;
    return tile;
  });
  const poolBottom = items.length ? y + TILE_HEIGHT : poolTop;

  // The rows, with their scales. Rows of the same measure and kind in different containers
  // (Partition's two sides, Bin Packing's bins) share the widest scale.
  // (Change-Making's coins repeat, so its rows run to their lines.)
  const totals = {
    size: change ? 0 : items.reduce((sum, item) => sum + Math.max(0, item.size), 0),
    value: items.reduce((sum, item) => sum + Math.max(0, item.value ?? 0), 0),
    count: 0,
  };
  const largest = {
    size: Math.max(0, ...items.map((item) => item.size)),
    value: Math.max(0, ...items.map((item) => item.value ?? 0)),
  };
  const raw = containers.flatMap((container) =>
    containerRows(
      container,
      rule,
      rule === "maxValueKnapsack" ||
        (typeof container.limit === "number" && container.atLeast != null),
    ).map((row, index) => ({
      ...row,
      container: container.id,
      containerIndex: container.index,
      index,
    })),
  );
  const domainOf = (row) => {
    // Nothing that fits is worth more than the fractional bound, so it stands in for the line.
    const line =
      row.kind === "most"
        ? mostReachable(items, containers[row.containerIndex].limit)
        : Math.max(row.line, 0);
    const total = totals[row.measure];
    if (line > 0 && total > SQUASH * line) {
      return Math.max(line * PAST_LINE, largest[row.measure] * 1.05);
    }
    return Math.max(line * 1.04, total, 1);
  };
  const shared = new Map();
  for (const row of raw) {
    const key = `${row.measure}:${row.kind}`;
    shared.set(key, Math.max(shared.get(key) ?? 0, domainOf(row)));
  }
  // A row's label and note share a line with the total read out at the track's right end,
  // unless the longest total the instance allows wouldn't fit beside them; then every row puts
  // its note on a line of its own under the label.
  const noteBelow = raw.some((row) => {
    const readout = `${formatAmount(Math.max(totals[row.measure], row.line))} ✓`;
    return (
      textWidth(row.label, 14) + 8 + textWidth(row.sub, 12) + 12 + textWidth(readout, 14) >
      trackWidth
    );
  });
  const rowHeight = ROW_HEIGHT + (noteBelow ? NOTE_LINE : 0);
  const containersY = poolBottom + 40;
  const rowsTop = containersY + (heading.length - 1) * HEADING_LINE + 16;
  const rows = raw.map((row, index) => {
    const domain = grouped ? shared.get(`${row.measure}:${row.kind}`) : domainOf(row);
    const scale = trackWidth / domain;
    const top = rowsTop + index * rowHeight;
    const lined = row.line !== null;
    const lineX = TRACK_X + (row.line ?? 0) * scale;
    const halfLabel = textWidth(row.lineLabel, 12) / 2 + 2;
    return {
      ...row,
      key: `${row.container}:${row.index}`,
      y: top,
      noteY: noteBelow ? top + NOTE_LINE : null,
      trackY: top + 22 + (noteBelow ? NOTE_LINE : 0) + (row.kind === "most" ? BOUND_LINE : 0),
      // A limit's track is the container itself, so it stops at the limit; a target's (or a
      // goal's) runs the whole length, the line marking the number to reach.
      trackWidth: row.kind === "limit" ? Math.min(trackWidth, row.line * scale) : trackWidth,
      trackEnd: TRACK_X + trackWidth,
      scale,
      domain,
      lineX: lined ? round(lineX) : null,
      lineLabelX: lined
        ? round(Math.min(Math.max(lineX, TRACK_X + halfLabel), TRACK_X + trackWidth - halfLabel))
        : null,
    };
  });
  let bottom =
    rowsTop + rows.length * rowHeight + (rows.some((row) => row.kind === "most") ? BOUND_LINE : 0);
  let beam = null;
  if (rule === "partition" && containers.length === 2) {
    // The beam's ends keep room for their labels inside the drawing, however narrow it is.
    beam = { x: drawingWidth / 2, y: bottom + 50, half: Math.min(BEAM, drawingWidth / 2 - 60) };
    bottom += 90;
  }

  const amounts = change && Number.isInteger(payload?.table?.amounts) ? payload.table.amounts : 0;
  let table = null;
  if (amounts > 0) {
    const tableHeading = wrapHeading("FEWEST COINS FOR EACH AMOUNT", trackWidth);
    const top = bottom + 14 + (tableHeading.length - 1) * HEADING_LINE + 14;
    const columns = trackWidth / 10 >= MIN_CELL_WIDTH + CELL_GAP ? 10 : 5;
    const step = (trackWidth + CELL_GAP) / columns;
    table = {
      heading: tableHeading,
      y: bottom + 14,
      cells: Array.from({ length: amounts }, (_, amount) => ({
        amount,
        x: round(PAD + (amount % columns) * step),
        y: top + Math.floor(amount / columns) * (CELL_HEIGHT + CELL_GAP),
        width: round(step - CELL_GAP),
        height: CELL_HEIGHT,
      })),
    };
    bottom = top + Math.ceil(amounts / columns) * (CELL_HEIGHT + CELL_GAP) + 4;
  }

  return {
    minX: 0,
    minY: 0,
    width: drawingWidth,
    height: bottom + 8,
    rule,
    grouped,
    poolHeading,
    containersHeading: heading,
    containersY,
    noteBelow,
    items: tiles,
    containers: containers.map(({ id, index, label }) => ({
      id,
      index,
      label: String(label ?? id),
    })),
    rows,
    beam,
    table,
    trackX: TRACK_X,
    trackEnd: TRACK_X + trackWidth,
  };
}

/**
 * Where a "most" row marks an amount (the best value so far, or the bound): how far along the
 * track it is, and its label's text and center, kept inside the track.
 * @returns {{x: number, text: string, labelX: number}}
 */
export function valueMark(row, amount, words) {
  const x = Math.min(TRACK_X + Math.max(0, amount) * row.scale, row.trackEnd);
  const text = `${words} ${formatAmount(amount)}`;
  const half = textWidth(text, MARK_SIZE) / 2 + 2;
  return {
    x: round(x),
    text,
    labelX: round(Math.min(Math.max(x, TRACK_X + half), row.trackEnd - half)),
  };
}

/**
 * The pieces a frame puts in one row: each item placed in the row's container, in instance
 * order, end to end from the track's left end. A piece that runs past the row's limit is `over`;
 * one that runs past the track's end is cut there (`clipped`).
 * @param {Object} row A row of layoutPacking().
 * @param {Array} items The layout's items.
 * @param {number[]} assign The frame's container index per item (-1: left out).
 * @returns {Array<{id: string, x: number, width: number, amount: number, over: boolean,
 *   clipped: boolean}>}
 */
export function rowSegments(row, items, assign) {
  const pieces = [];
  if (!Array.isArray(assign)) return pieces;
  const end = row.trackEnd;
  let at = 0;
  for (const item of items) {
    if (assign[item.index] !== row.containerIndex) continue;
    const amount = row.measure === "value" ? (item.value ?? 0) : item.size;
    const from = TRACK_X + at * row.scale;
    at += Math.max(0, amount);
    if (from >= end) {
      pieces.push({
        id: item.id,
        x: end,
        width: 0,
        amount,
        over: row.kind === "limit",
        clipped: true,
      });
      continue;
    }
    const to = TRACK_X + at * row.scale;
    const width = Math.max(2, Math.min(to, end) - from);
    pieces.push({
      id: item.id,
      x: round(from),
      width: round(width),
      amount,
      over: row.kind === "limit" && at > row.line,
      clipped: to > end + 0.01,
    });
  }
  return pieces;
}

/**
 * The pieces a frame puts in one of Change-Making's rows, end to end in coin order: a piece per
 * coin used, as long as its value (the Amount row) or as every other (the Coins row). Past
 * MOST_PIECES coins, the coins of one value are one piece (`25 ×4,000`).
 * @param {Object} row A row of layoutPacking().
 * @param {Array} items The layout's items (the coins).
 * @param {number[]} counts The frame's count per coin.
 * @returns {Array} As rowSegments(), each with a `key` of its own and the `text` it shows.
 */
export function changeSegments(row, items, counts) {
  if (!Array.isArray(counts)) return [];
  const used = counts.reduce((sum, count) => sum + count, 0);
  const pieces = [];
  let at = 0;
  for (const item of items) {
    const count = counts[item.index] ?? 0;
    const merged = used > MOST_PIECES;
    const each = row.measure === "count" ? 1 : item.size;
    for (let n = 0; n < (merged ? Math.min(count, 1) : count); n++) {
      const x = TRACK_X + at * row.scale;
      at += merged ? each * count : each;
      const to = TRACK_X + at * row.scale;
      pieces.push({
        id: item.id,
        key: `${item.id}-${n}`,
        x: round(Math.min(x, row.trackEnd)),
        width: round(Math.max(2, Math.min(to, row.trackEnd) - x)),
        amount: item.size,
        text: merged && count > 1 ? `${item.label} ×${count.toLocaleString("en-US")}` : item.label,
        over: row.kind === "limit" && at > row.line,
        clipped: to > row.trackEnd + 0.01,
      });
    }
  }
  return pieces;
}

/**
 * How one cell of Change-Making's table is drawn at a step, from the frame's annotations.
 * @param {Object|null} table The frame's `table`.
 * @param {number} amount The cell's amount.
 * @param {boolean} answered Whether the frame is a correct Done.
 * @returns {{state: string, read: "read"|"pick"|null, text: string}} The shared state it takes
 *   its look from, whether the step read it (`pick`: and kept it), and its text ("" until worked
 *   out, "∞" when no coins make it).
 */
export function tableCell(table, amount, answered) {
  const best = Array.isArray(table?.best) ? table.best[amount] : null;
  const text = typeof best === "number" ? String(best) : best === "inf" ? "∞" : "";
  let state = "Background";
  if (table?.bad === amount) state = "Rejected";
  else if (table?.cur === amount) state = "ElementHighlight";
  else if (table?.path?.includes(amount)) state = answered ? "Solution" : "Committed";
  const read = table?.pick === amount ? "pick" : table?.reads?.includes(amount) ? "read" : null;
  return { state, read, text };
}

/**
 * How far Partition's beam tips for sides holding `a` and `b` (negative: toward S1, on the left).
 * @returns {number} Degrees, within ±MAX_TILT.
 */
export function beamTilt(a, b, total) {
  const tilt = ((b - a) / Math.max(1, total)) * 40;
  return Math.max(-MAX_TILT, Math.min(MAX_TILT, tilt));
}
