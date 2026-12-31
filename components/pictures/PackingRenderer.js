// components/pictures/PackingRenderer.js
//
// #207: the Packing picture type (ReduxISU/Redux#669), Redux's PICTURE-TYPES.md "Packing". Every
// number problem that asks which items go where so a total hits its mark, one drawing for all:
//   - partition (Partition): two sides, S1 and S2, each needing half the total;
//   - subsetSum (Subset Sum): one container, Chosen, needing exactly T;
//   - knapsack (Knapsack): one knapsack, its weights at most W and its values at least V;
//   - binPacking (Bin Packing): up to K bins, each holding at most C;
//   - changeMaking (Change-Making, Redux#1014): coins used again and again, each drawn once with
//     how many are in the change (`counts`), the change held to exactly X and to at most K coins,
//     and under it the solver's table of the fewest coins for each amount (`table`).
//
// The payload holds the items (size, and a knapsack item's value) and the containers with their
// lines (`target`, `limit`, `atLeast`); each frame holds the states (`items`, `containers`: an id
// that is absent is Background), which container each item is in (`assign`, -1 for none) and
// each container's totals. Partition's sides and Bin Packing's bins color their items by
// container (an annotation, not a state): the item's state then shows as its outline, as a
// colored graph node's does.
//
// Layout is packingLayout.js's pure function of the payload: items in a pool at the top, each
// container's lines as rows to scale below. Hovering, focusing or tapping an item traces it (its
// tile and its piece in a row, in the trace color, everything else faded by color); a container
// traces the items in it. The diagram opens fitted to its box and zooms and pans with
// DiagramZoom.js. The layout takes the box's width (up to its own 480), so on a phone the picture
// is drawn at its own size, its text at 11.5 to 14 px, rather than shrunk to fit.
//
// #250: nothing here can be dragged. The pool is the instance's order and the rows are drawn to
// scale from each frame's placement, so a moved piece would only say something the solver
// didn't.
//
// #239: a gadget's pieces (`highlightIds`, `gadgetColors`; gadgetRings.js) are marked wherever
// they are drawn: an item's tile in the pool gets a ring just outside it (inside the gap between
// tiles), its piece in a container's row a ring just inside the piece (pieces sit edge to edge),
// and a container's track (every row of it) a ring just outside the track.

import Box from "@mui/material/Box";
import { Fragment, useMemo, useRef, useState } from "react";
import { paletteVars } from "../theme";
import DiagramZoom from "./DiagramZoom";
import { GadgetRect, useGadgetMarks } from "./gadgetRings";
import { FAINT_FILTER, groupColors, MONO, nodeLook, TRACE_COLOR } from "./graphPieces";
import {
  beamTilt,
  changeSegments,
  formatAmount,
  HEADING_LINE,
  HEADING_SIZE,
  HEADING_SPACING,
  layoutPacking,
  MARK_SIZE,
  NUMBER_SIZE,
  rowSegments,
  TRACK_HEIGHT,
  tableCell,
  textWidth,
  valueMark,
} from "./packingLayout";
import { pictureStateStyle, stateOf } from "./pictureStates";
import { PICTURE_CANVAS } from "./pictureSx";
import { useBoxWidth } from "./useBoxWidth";

/** The dashed line a row's total is held to, and its dash. */
const LINE_DASH = "5 4";

/** The mark of Branch and Bound's bound (Maximum-Value Knapsack), and its dash. */
const BOUND_DASH = "3 3";

/** The ring of a table cell the step reads (Change-Making); the one it keeps has a solid ring. */
const READ_DASH = "3 2.5";

/** How wide a cut piece must be to hold its » (and the room it keeps for it). */
const CUT_ROOM = 16;

function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/** A heading over the pool or the rows, a line per `lines` entry. */
function Heading({ id, lines, y }) {
  return (
    <text
      x={20}
      y={y}
      data-heading={id}
      fill={paletteVars.text.secondary}
      fontFamily={MONO}
      fontSize={HEADING_SIZE}
      fontWeight={700}
      letterSpacing={`${HEADING_SPACING}em`}
    >
      {lines.map((line, index) => (
        // A space ends every line but the last, so the heading still reads as one sentence.
        <tspan key={line} x={20} dy={index ? HEADING_LINE : 0}>
          {index < lines.length - 1 ? `${line} ` : line}
        </tspan>
      ))}
    </text>
  );
}

/** A frame's container index per item, or null when the frame places nothing (before Run). */
function assignOf(frame, count) {
  const assign = frame?.assign;
  return Array.isArray(assign) && assign.length === count ? assign : null;
}

/**
 * How an item looks: its state's look, or, for one the solver tries now that is also in the best
 * set so far (Maximum-Value Knapsack), the ring of the first on the fill of the second.
 */
function itemLook(state, group, kept) {
  const look = nodeLook(state, group);
  if (!kept || state !== "ElementHighlight") return look;
  const { fill, ink, bold } = nodeLook("Committed");
  return { ...look, fill, ink, bold };
}

/** The pieces a frame puts in a row: by count for Change-Making's coins, else by container. */
function piecesOf(row, layout, frame) {
  return layout.rule === "changeMaking"
    ? changeSegments(row, layout.items, frame?.counts)
    : rowSegments(row, layout.items, assignOf(frame, layout.items.length));
}

/**
 * Whether a row's line is met (true), missed (false) or not judged (null), as the container's
 * state says: a Covered container meets every line, and a Rejected one misses the line its own
 * total misses (a knapsack can be within W but short of V).
 */
function rowVerdict(row, containerState, total) {
  // As much value as fits: there is no line to meet.
  if (row.kind === "most") return null;
  if (containerState === "Covered" || containerState === "Solution") return true;
  if (containerState !== "Rejected" || typeof total !== "number") return null;
  if (row.kind === "limit") return total <= row.line;
  if (row.kind === "atLeast") return total >= row.line;
  return total === row.line;
}

/**
 * @param {Object} props See components/pictures/registry.js for the props every renderer gets.
 * @param {string} props.idPrefix Prefixes every id rendered here.
 * @param {string} props.name The visualization's name, for the diagram's label.
 * @param {Object} props.payload The Packing payload.
 * @param {Object} props.frame The frame to draw.
 * @param {string[]} [props.highlightIds] Gadget piece ids to mark (#239).
 * @param {Object<string, string>} [props.gadgetColors] Color mode's marks, by piece id (#239).
 */
export default function PackingRenderer({
  idPrefix,
  name,
  payload,
  frame,
  highlightIds,
  gadgetColors,
}) {
  const gadgetOf = useGadgetMarks(highlightIds, gadgetColors);
  const boxRef = useRef(null);
  const boxWidth = useBoxWidth(boxRef);
  const layout = useMemo(() => layoutPacking(payload, boxWidth ?? undefined), [payload, boxWidth]);
  const [hover, setHover] = useState(null);
  const [pinned, setPinned] = useState(null);

  const assign = assignOf(frame, layout.items.length);
  const totals = Array.isArray(frame?.totals) ? frame.totals : null;
  const containerOf = (item) => (assign ? assign[item.index] : -1);
  const change = layout.rule === "changeMaking";
  const countOf = (item) => (change ? (frame?.counts?.[item.index] ?? 0) : 0);
  const kept = Array.isArray(frame?.best) ? frame.best : null;
  const isKept = (item) => kept?.[item.index] === 0;
  const answered = frame?.event === "Done" && frame?.ok === true;
  const groupOf = (item) =>
    layout.grouped && containerOf(item) >= 0 ? containerOf(item) : undefined;

  // What is traced: an item, or a container and the items in it. (Ids from an earlier payload,
  // after the instance changed, trace nothing.)
  const pointedAt = hover ?? pinned;
  const tracedItem = layout.items.find((item) => item.id === pointedAt) ?? null;
  const tracedContainer = layout.containers.find((box) => box.id === pointedAt) ?? null;
  let near = null;
  if (tracedItem) near = new Set([tracedItem.id]);
  else if (tracedContainer) {
    near = new Set(
      layout.items
        // (Both of Change-Making's lines hold every coin in the change.)
        .filter((item) =>
          change ? countOf(item) > 0 : containerOf(item) === tracedContainer.index,
        )
        .map((item) => item.id),
    );
  }
  const faintItem = (id) => near !== null && !near.has(id);

  const toggle = (id) => setPinned((current) => (current === id ? null : id));
  const traceProps = (id) => ({
    "data-focusable": "",
    tabIndex: 0,
    role: "button",
    "aria-pressed": pinned === id,
    onPointerEnter: (event) => {
      if (event.pointerType === "mouse") setHover(id);
    },
    onPointerLeave: (event) => {
      if (event.pointerType === "mouse") setHover(null);
    },
    onFocus: () => setHover(id),
    onBlur: () => setHover(null),
    onClick: () => toggle(id),
    onKeyDown: (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggle(id);
      }
    },
  });

  const containerLabel = (index) => layout.containers[index]?.label ?? `container ${index + 1}`;
  const plain = pictureStateStyle("Background");
  const bestStyle = pictureStateStyle("Committed");
  const boundStyle = pictureStateStyle("ElementHighlight");
  const label = change
    ? `${name}: ${plural(layout.items.length, "coin")}, ${layout.rows.map((row) => `${row.label.toLowerCase()} ${row.sub}`).join(", ")}.`
    : `${name}: ${plural(layout.items.length, "item")} and ${plural(layout.containers.length, layout.rule === "binPacking" ? "bin" : "container")}.`;

  // Partition's beam: the two sides' totals.
  let tilt = 0;
  let sides = null;
  if (layout.beam && totals) {
    const a = totals[0]?.size;
    const b = totals[1]?.size;
    if (typeof a === "number" && typeof b === "number") {
      sides = [a, b];
      tilt = beamTilt(a, b, a + b);
    }
  }

  return (
    <Box
      ref={boxRef}
      id={`${idPrefix}-packing`}
      data-packing-rule={layout.rule}
      data-drawing-width={layout.width}
      sx={{ width: "100%", minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}
    >
      <DiagramZoom
        idPrefix={idPrefix}
        label={label}
        drawing={layout}
        resetOn={[payload, layout.width]}
      >
        <Heading id="items" lines={layout.poolHeading} y={22} />
        <g data-layer="items">
          {layout.items.map((item) => {
            const state = stateOf(frame?.items, item.id);
            const group = groupOf(item);
            const look = itemLook(state, group, isKept(item));
            const faint = faintItem(item.id);
            const traced = near !== null && !faint;
            const where = containerOf(item);
            const count = countOf(item);
            const badge = count > 0 ? `×${count.toLocaleString("en-US")}` : null;
            const badgeWidth = badge ? textWidth(badge, 11.5) + 10 : 0;
            const parts = [
              `${change ? "Coin" : "Item"} ${item.number === null ? "" : `${item.number} `}${item.label}`,
            ];
            if (change) parts.push(count > 0 ? `${count} in the change` : "not in the change");
            else
              parts.push(
                item.value !== null
                  ? `weight ${item.size}, value ${item.value}`
                  : `size ${formatAmount(item.size)}`,
              );
            // An item looked at but kept out (a Subset Sum approximation's number that its best
            // sum doesn't use) is not "left out": the run is still deciding.
            if (change) {
              // Said above, with how many.
            } else if (assign && where >= 0) parts.push(`in ${containerLabel(where)}`);
            else if (assign && state === "ElementHighlight") {
              parts.push(
                layout.containers.length === 1 ? `not in ${containerLabel(0)}` : "in no container",
              );
            } else if (assign) parts.push("left out");
            if (isKept(item)) parts.push("in the best set so far");
            if (state !== "Background") parts.push(pictureStateStyle(state).legend);
            return (
              // biome-ignore lint/a11y/useSemanticElements: an SVG group can't be a <button>.
              <g
                key={item.id}
                data-item-id={item.id}
                data-state={state}
                data-group={group}
                data-container={assign ? where : undefined}
                data-count={change ? count : undefined}
                data-traced={near ? (faint ? "faint" : "trace") : undefined}
                aria-label={parts.join(", ")}
                style={faint ? { filter: FAINT_FILTER } : undefined}
                {...traceProps(item.id)}
              >
                <rect
                  x={item.x}
                  y={item.y}
                  width={item.width}
                  height={item.height}
                  rx={7}
                  data-body=""
                  fill={look.fill}
                  stroke={traced ? TRACE_COLOR : look.line}
                  strokeWidth={traced ? 3 : look.strokeWidth}
                  strokeDasharray={traced ? undefined : look.dash}
                />
                <GadgetRect
                  id={item.id}
                  color={gadgetOf(item.id)}
                  x={item.x}
                  y={item.y}
                  width={item.width}
                  height={item.height}
                  rx={7}
                  gap={2.5}
                />
                {item.number !== null && (
                  <text
                    x={item.x + 9}
                    y={item.y + item.height / 2}
                    data-number=""
                    dominantBaseline="central"
                    fill={state === "Background" ? paletteVars.text.secondary : look.ink}
                    fontFamily={MONO}
                    fontSize={NUMBER_SIZE}
                    pointerEvents="none"
                  >
                    #{item.number}
                  </text>
                )}
                <text
                  x={item.x + (item.width + item.numberWidth) / 2}
                  y={item.y + item.height / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={look.ink}
                  fontFamily={MONO}
                  fontSize={13.5}
                  fontWeight={look.bold ? 700 : 400}
                  pointerEvents="none"
                >
                  {item.text}
                </text>
                {badge && (
                  <g data-badge={badge} pointerEvents="none">
                    <rect
                      x={item.x + item.width - 10}
                      y={item.y - 9}
                      width={badgeWidth}
                      height={17}
                      rx={8.5}
                      fill={paletteVars.text.primary}
                      stroke={PICTURE_CANVAS}
                      strokeWidth={1.5}
                    />
                    <text
                      x={item.x + item.width - 10 + badgeWidth / 2}
                      y={item.y - 0.5}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={PICTURE_CANVAS}
                      fontFamily={MONO}
                      fontSize={11.5}
                      fontWeight={700}
                    >
                      {badge}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>
        <Heading id="containers" lines={layout.containersHeading} y={layout.containersY} />
        <g data-layer="rows">
          {layout.rows.map((row) => {
            // (A "most" row has no line, so the knapsack's state, met or missed, is the Weight row's.)
            const most = row.kind === "most";
            const state = most ? "Background" : stateOf(frame?.containers, row.container);
            const best =
              most && typeof frame?.bestValue === "number"
                ? valueMark(row, frame.bestValue, "best so far")
                : null;
            const bound =
              most && typeof frame?.bound === "number"
                ? valueMark(row, frame.bound, "at most")
                : null;
            const style = pictureStateStyle(state);
            const stated = state !== "Background";
            // (Change-Making's Coins row counts coins, which Redux sends as the container's size.)
            const total =
              totals?.[row.containerIndex]?.[row.measure === "count" ? "size" : row.measure];
            const verdict = rowVerdict(row, state, total);
            const pieces = piecesOf(row, layout, frame);
            const faintRow =
              tracedItem !== null
                ? !pieces.some((piece) => piece.id === tracedItem.id)
                : tracedContainer !== null && tracedContainer.id !== row.container;
            const groupLine = layout.grouped ? groupColors(row.containerIndex).line : null;
            const parts = [`${row.label}: ${row.sub}`];
            if (row.label !== containerLabel(row.containerIndex)) {
              parts.unshift(containerLabel(row.containerIndex));
            }
            if (assign) {
              const inside = pieces.map(
                (piece) => piece.text ?? layout.items.find((item) => item.id === piece.id).label,
              );
              parts.push(inside.length ? `holds ${inside.join(", ")}` : "empty");
            }
            if (typeof total === "number") parts.push(`total ${formatAmount(total)}`);
            if (best) parts.push(best.text);
            if (bound) parts.push(`${bound.text} from here`);
            if (verdict !== null) parts.push(verdict ? "line met" : "line missed");
            if (stated) parts.push(style.legend);
            const readout =
              typeof total === "number"
                ? `${formatAmount(total)}${verdict === null ? "" : verdict ? " ✓" : " ✗"}`
                : "";
            return (
              // biome-ignore lint/a11y/useSemanticElements: an SVG group can't be a <button>.
              <g
                key={row.key}
                data-row-id={row.key}
                data-container-id={row.container}
                data-measure={row.measure}
                data-line-kind={row.kind}
                data-state={state}
                data-total={typeof total === "number" ? total : undefined}
                data-verdict={verdict === null ? undefined : verdict ? "met" : "missed"}
                data-traced={near ? (faintRow ? "faint" : "trace") : undefined}
                aria-label={parts.join(", ")}
                style={faintRow ? { filter: FAINT_FILTER } : undefined}
                {...traceProps(row.container)}
              >
                <text
                  x={20}
                  y={row.y + 8}
                  data-row-label=""
                  dominantBaseline="central"
                  fill={stated ? style.text : paletteVars.text.primary}
                  fontFamily={MONO}
                  fontSize={14}
                  fontWeight={700}
                >
                  {row.label}
                  {row.noteY === null && (
                    <tspan
                      dx={8}
                      fill={paletteVars.text.secondary}
                      fontSize={12}
                      fontWeight={400}
                      data-row-sub=""
                    >
                      {row.sub}
                    </tspan>
                  )}
                </text>
                {/* Too long to share the line with the total: the note gets its own. */}
                {row.noteY !== null && (
                  <text
                    x={20}
                    y={row.noteY + 8}
                    data-row-sub=""
                    dominantBaseline="central"
                    fill={paletteVars.text.secondary}
                    fontFamily={MONO}
                    fontSize={12}
                  >
                    {row.sub}
                  </text>
                )}
                <text
                  x={layout.trackEnd}
                  y={row.y + 8}
                  data-readout={readout}
                  textAnchor="end"
                  dominantBaseline="central"
                  fill={
                    verdict === null
                      ? paletteVars.text.primary
                      : pictureStateStyle(verdict ? "Covered" : "Rejected").text
                  }
                  fontFamily={MONO}
                  fontSize={14}
                  fontWeight={700}
                >
                  {readout}
                </text>
                <rect
                  x={layout.trackX}
                  y={row.trackY}
                  width={row.trackWidth}
                  height={TRACK_HEIGHT}
                  rx={6}
                  data-track=""
                  fill={stated ? style.fill : paletteVars.surface.main}
                  stroke={stated ? style.line : (groupLine ?? plain.line)}
                  strokeWidth={stated ? 2.4 : 1.2}
                  strokeDasharray={style.dash}
                />
                <GadgetRect
                  id={row.container}
                  color={gadgetOf(row.container)}
                  x={layout.trackX}
                  y={row.trackY}
                  width={row.trackWidth}
                  height={TRACK_HEIGHT}
                  rx={6}
                  gap={2}
                />
                {best && best.x > layout.trackX && (
                  <rect
                    data-best-bar=""
                    x={layout.trackX}
                    y={row.trackY}
                    width={best.x - layout.trackX}
                    height={TRACK_HEIGHT}
                    rx={6}
                    fill={bestStyle.fill}
                    stroke={bestStyle.line}
                    strokeWidth={2.4}
                    strokeDasharray={bestStyle.dash}
                  />
                )}
                {best && (
                  <g data-best-value={frame.bestValue} pointerEvents="none">
                    <text
                      x={best.labelX}
                      y={row.trackY + 48}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={bestStyle.text}
                      fontFamily={MONO}
                      fontSize={MARK_SIZE}
                      fontWeight={700}
                    >
                      {best.text}
                    </text>
                  </g>
                )}
                {pieces.map((piece) => {
                  const item = layout.items.find((candidate) => candidate.id === piece.id);
                  const itemState = stateOf(frame?.items, item.id);
                  const over = piece.over;
                  const look = itemLook(
                    over ? "Rejected" : itemState,
                    over ? undefined : groupOf(item),
                    isKept(item),
                  );
                  const traced = tracedItem?.id === item.id;
                  const text = piece.text ?? formatAmount(piece.amount);
                  // The piece cut at the track's end keeps room at its end for the » that says so;
                  // one too narrow for it (on a narrow drawing) has the » just past the track.
                  const cut = piece.clipped && piece.width > 0;
                  const cutInside = cut && piece.width >= CUT_ROOM;
                  const room = cutInside ? piece.width - CUT_ROOM : piece.width;
                  const fits = room >= textWidth(text, 12.5) + 6;
                  const fill = over ? pictureStateStyle("Rejected").line : look.fill;
                  const ink = over ? PICTURE_CANVAS : look.ink;
                  return (
                    <Fragment key={piece.key ?? piece.id}>
                      <g
                        data-piece-for={piece.id}
                        data-over={over ? "true" : undefined}
                        data-clipped={piece.clipped ? "true" : undefined}
                        pointerEvents="none"
                      >
                        <rect
                          x={piece.x}
                          y={row.trackY + 3}
                          width={piece.width}
                          height={24}
                          rx={4}
                          fill={fill}
                          stroke={traced ? TRACE_COLOR : over ? fill : look.line}
                          strokeWidth={traced ? 3 : 1.4}
                          strokeDasharray={traced || over ? undefined : look.dash}
                        />
                        {piece.width > 8 && (
                          <GadgetRect
                            id={piece.id}
                            color={gadgetOf(piece.id)}
                            x={piece.x}
                            y={row.trackY + 3}
                            width={piece.width}
                            height={24}
                            // rx + gap: corners rounded 2 units inside the piece's own 4.
                            rx={4.5}
                            gap={-2.5}
                          />
                        )}
                        {fits && (
                          <text
                            x={piece.x + room / 2}
                            y={row.trackY + 15}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill={ink}
                            fontFamily={MONO}
                            fontSize={12.5}
                            fontWeight={700}
                          >
                            {text}
                          </text>
                        )}
                        {cutInside && (
                          <text
                            x={layout.trackEnd - 4}
                            y={row.trackY + 15}
                            data-cut=""
                            textAnchor="end"
                            dominantBaseline="central"
                            fill={ink}
                            fontFamily={MONO}
                            fontSize={12}
                            fontWeight={700}
                          >
                            »
                          </text>
                        )}
                      </g>
                      {cut && !cutInside && (
                        <text
                          x={layout.trackEnd + 3}
                          y={row.trackY + 15}
                          data-cut=""
                          dominantBaseline="central"
                          fill={paletteVars.text.primary}
                          fontFamily={MONO}
                          fontSize={12}
                          fontWeight={700}
                          pointerEvents="none"
                        >
                          »
                        </text>
                      )}
                    </Fragment>
                  );
                })}
                {row.line !== null && (
                  <>
                    {/* A halo in the canvas color keeps the line readable across the pieces. */}
                    <line
                      x1={row.lineX}
                      x2={row.lineX}
                      y1={row.trackY - 5}
                      y2={row.trackY + 35}
                      stroke={PICTURE_CANVAS}
                      strokeWidth={4.5}
                      pointerEvents="none"
                    />
                    <line
                      x1={row.lineX}
                      x2={row.lineX}
                      y1={row.trackY - 5}
                      y2={row.trackY + 35}
                      data-line={row.line}
                      stroke={paletteVars.text.primary}
                      strokeWidth={1.8}
                      strokeDasharray={LINE_DASH}
                      pointerEvents="none"
                    />
                    <text
                      x={row.lineLabelX}
                      y={row.trackY + 48}
                      data-line-label={row.lineLabel}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={paletteVars.text.primary}
                      fontFamily={MONO}
                      fontSize={12}
                    >
                      {row.lineLabel}
                    </text>
                  </>
                )}
                {bound && (
                  <g data-bound={frame.bound} pointerEvents="none">
                    {[
                      { stroke: PICTURE_CANVAS, strokeWidth: 5 },
                      { stroke: boundStyle.line, strokeWidth: 2.4, strokeDasharray: BOUND_DASH },
                    ].map((line) => (
                      <line
                        key={line.stroke}
                        x1={bound.x}
                        x2={bound.x}
                        y1={row.trackY - 5}
                        y2={row.trackY + 35}
                        {...line}
                      />
                    ))}
                    <text
                      x={bound.labelX}
                      y={row.trackY - 13}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={boundStyle.text}
                      fontFamily={MONO}
                      fontSize={MARK_SIZE}
                      fontWeight={700}
                    >
                      {bound.text}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>
        {layout.table && (
          <g data-layer="table">
            <Heading id="table" lines={layout.table.heading} y={layout.table.y} />
            {layout.table.cells.map((cell) => {
              const { state, read, text } = tableCell(frame?.table, cell.amount, answered);
              const look = nodeLook(state);
              const highlight = pictureStateStyle("ElementHighlight");
              return (
                <g
                  key={cell.amount}
                  data-amount={cell.amount}
                  data-state={state}
                  data-read={read ?? undefined}
                  data-best={text || undefined}
                >
                  <title>
                    {text === ""
                      ? `${cell.amount}: not worked out`
                      : text === "∞"
                        ? `${cell.amount}: can't be made`
                        : `${cell.amount}: ${plural(Number(text), "coin")}`}
                  </title>
                  <rect
                    x={cell.x}
                    y={cell.y}
                    width={cell.width}
                    height={cell.height}
                    rx={4}
                    fill={look.fill}
                    stroke={read ? highlight.line : look.line}
                    strokeWidth={read ? 2.4 : state === "Background" ? 1.1 : look.strokeWidth}
                    strokeDasharray={read === "read" ? READ_DASH : read ? undefined : look.dash}
                  />
                  <text
                    x={cell.x + cell.width / 2}
                    y={cell.y + 10.5}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={state === "Background" ? paletteVars.text.secondary : look.ink}
                    fontFamily={MONO}
                    fontSize={11.5}
                  >
                    {cell.amount}
                  </text>
                  <text
                    x={cell.x + cell.width / 2}
                    y={cell.y + 25}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={look.ink}
                    fontFamily={MONO}
                    fontSize={13}
                    fontWeight={700}
                  >
                    {text}
                  </text>
                </g>
              );
            })}
          </g>
        )}
        {layout.beam && (
          <g data-beam="" data-tilt={tilt.toFixed(1)} pointerEvents="none">
            <polygon
              points={`${layout.beam.x - 12},${layout.beam.y + 24} ${layout.beam.x + 12},${layout.beam.y + 24} ${layout.beam.x},${layout.beam.y + 2}`}
              fill={plain.line}
            />
            <g transform={`rotate(${tilt.toFixed(2)} ${layout.beam.x} ${layout.beam.y})`}>
              <line
                x1={layout.beam.x - layout.beam.half}
                x2={layout.beam.x + layout.beam.half}
                y1={layout.beam.y}
                y2={layout.beam.y}
                stroke={paletteVars.text.primary}
                strokeWidth={3}
                strokeLinecap="round"
              />
              {[0, 1].map((side) => (
                <text
                  key={side}
                  x={layout.beam.x + (side ? 1 : -1) * layout.beam.half}
                  y={layout.beam.y - 12}
                  data-beam-side={side}
                  textAnchor="middle"
                  fill={paletteVars.text.primary}
                  fontFamily={MONO}
                  fontSize={12.5}
                  fontWeight={700}
                >
                  {`${containerLabel(side)}${sides ? ` ${formatAmount(sides[side])}` : ""}`}
                </text>
              ))}
            </g>
          </g>
        )}
      </DiagramZoom>
    </Box>
  );
}

/**
 * The Legend's entries for what a Packing picture draws besides states: the line a total is held
 * to and its ✓ / ✗, each side's or bin's color (only those the run uses), a piece past a limit,
 * and Change-Making's count badges and table marks.
 * @returns {Array<{key: string, text: string, swatch: Object}>}
 */
export function packingAnnotations(payload, frames) {
  const entries = [];
  const list = Array.isArray(frames) ? frames.filter(Boolean) : [];
  const rule = payload?.rule;
  const containers = Array.isArray(payload?.containers) ? payload.containers : [];
  if (rule === "partition" || rule === "binPacking") {
    const used = new Set();
    for (const frame of list) {
      for (const index of Array.isArray(frame.assign) ? frame.assign : []) {
        if (Number.isInteger(index) && index >= 0) used.add(index);
      }
    }
    for (const index of [...used].sort((a, b) => a - b)) {
      const colors = groupColors(index);
      const name = containers[index]?.label ?? `Container ${index + 1}`;
      entries.push({
        key: `group-${index}`,
        text: `${name} (${rule === "partition" ? "items on this side" : "items in this bin"})`,
        swatch: { kind: "fill", fill: colors.fill, line: colors.line },
      });
    }
  }
  if (containers.length) {
    entries.push({
      key: "line",
      text: "Dashed line (the number a total must reach or stay within)",
      swatch: { kind: "line", color: paletteVars.text.primary, dash: LINE_DASH },
    });
  }
  if (list.some((frame) => frame.containers && Object.keys(frame.containers).length > 0)) {
    entries.push({
      key: "verdict",
      text: "Tick or cross (the total meets or misses its line)",
      swatch: { kind: "text", text: "✓✗" },
    });
  }
  if (list.some((frame) => frame.counts?.some((count) => count > 0))) {
    entries.push({
      key: "count",
      text: "×n (how many of that coin are in the change)",
      swatch: { kind: "text", text: "×2" },
    });
  }
  const ring = pictureStateStyle("ElementHighlight").line;
  if (list.some((frame) => frame.table?.reads?.length)) {
    entries.push({
      key: "read",
      text: "Dashed cell (an amount this step reads; the solid ring is the one it keeps)",
      swatch: { kind: "line", color: ring, dash: READ_DASH },
    });
  }
  if (list.some((frame) => frame.table?.path?.length)) {
    const kept = pictureStateStyle("Committed");
    entries.push({
      key: "path",
      text: "Dashed green cell (an amount on the way back from X)",
      swatch: { kind: "line", color: kept.line, dash: kept.dash },
    });
  }
  if (list.some((frame) => frame.table?.best?.includes("inf"))) {
    entries.push({
      key: "cannot",
      text: "∞ (no coins add up to this amount)",
      swatch: { kind: "text", text: "∞" },
    });
  }
  if (list.some((frame) => typeof frame.bestValue === "number")) {
    const kept = pictureStateStyle("Committed");
    entries.push({
      key: "best",
      text: "Dashed green bar (the most a set that fits has been worth so far)",
      swatch: { kind: "line", color: kept.line, dash: kept.dash },
    });
  }
  if (list.some((frame) => typeof frame.bound === "number")) {
    entries.push({
      key: "bound",
      text: "Dashed blue line (the most this branch could still be worth)",
      swatch: { kind: "line", color: ring, dash: BOUND_DASH },
    });
  }
  const layout = layoutPacking(payload);
  const over = list.some((frame) =>
    layout.rows.some((row) => piecesOf(row, layout, frame).some((piece) => piece.over)),
  );
  if (over) {
    entries.push({
      key: "over",
      text: "Red piece (past the limit)",
      swatch: {
        kind: "fill",
        fill: pictureStateStyle("Rejected").line,
        line: pictureStateStyle("Rejected").line,
      },
    });
  }
  return entries;
}
