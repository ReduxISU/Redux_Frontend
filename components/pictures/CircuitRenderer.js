// components/pictures/CircuitRenderer.js
//
// #338: the Boolean Circuit picture type (ReduxISU/Redux#1056), Redux's PICTURE-TYPES.md "Boolean
// Circuit": CircuitSAT's inputs on the left, its AND, OR and NOT gates in the order they are
// evaluated, and the output on the right. A wire carrying 1 is thick and solid and one carrying 0
// thin and dashed, with the digit where the wire starts, so the values read without color. Green
// is kept for the answer: the output, once an assignment makes it 1.
//
// The payload is the circuit (`inputs`, `gates`: {name, op, in}, `output`); each frame holds the
// value of every wire known so far (`values`, 0 or 1 by the name of the input or gate it comes
// from) and the states of the gates (`nodes`) and of their connections (`edges`, `g1.1` and
// `g1.2`): an id that is absent is Background. The gate being evaluated and what it reads are
// highlighted; an output that comes out 0 is Rejected.
//
// Layout is circuitLayout.js's pure function of the payload, so nothing moves while the steps
// play. In a box too narrow for it (a phone) the circuit runs from top to bottom instead. Hovering, focusing or tapping an input or a gate traces the wires into and out of it,
// everything else faded by color. The diagram opens fitted to its box and zooms and pans with
// DiagramZoom.js; zoomed in, stepping keeps the gate being evaluated and what it reads in view.
//
// #250: nothing here can be dragged: a gate's column says when it can be evaluated.
//
// #239: a gadget's pieces (`highlightIds`, `gadgetColors`; gadgetRings.js) get a ring around their
// input or gate and a band under their connection.

import Box from "@mui/material/Box";
import { useMemo, useRef, useState } from "react";
import { paletteVars } from "../theme";
import {
  GATE_HEIGHT,
  GATE_WIDTH,
  gateLabel,
  INPUT_HEIGHT,
  INPUT_SIZE,
  LABEL_GAP,
  LABEL_LEADING,
  LABEL_SIZE,
  layoutCircuit,
  OUTPUT_KEY,
  VALUE_SIZE,
} from "./circuitLayout";
import DiagramZoom from "./DiagramZoom";
import { GadgetRect, GadgetUnderlay, useGadgetMarks } from "./gadgetRings";
import { FAINT_EDGE, FAINT_FILTER, MONO, nodeLook, TRACE_COLOR } from "./graphPieces";
import { pictureStateStyle, stateOf } from "./pictureStates";
import { StepFact } from "./secondarySlots";
import { useBoxWidth } from "./useBoxWidth";

/** The scale (CSS px per drawing unit) the circuit's text reads at: its design size. */
const READABLE_SCALE = 1;
const FRAME_MARGIN = 16;
/** About how tall a phone lets the picture be, to judge which way round it reads larger. */
const DOWN_HEIGHT = 600;

/** How a wire looks by the value it carries: 1, 0, or none yet. */
const WIRE_LOOKS = {
  1: { line: paletteVars.text.primary, width: 3.2, dash: undefined },
  0: { line: paletteVars.text.secondary, width: 1.5, dash: "5 4" },
  none: { line: paletteVars.viz.edge, width: 1.5, dash: undefined },
};

function wireLook(value, state) {
  const look = WIRE_LOOKS[value] ?? WIRE_LOOKS.none;
  return state === "Background" ? look : { ...look, line: pictureStateStyle(state).line };
}

/** A gate's outline: the standard shapes (AND a D, OR a shield, NOT a triangle with a circle). */
function gatePath(op, x, y) {
  const w = GATE_WIDTH;
  const h = GATE_HEIGHT;
  if (op === "NOT") return `M${x},${y + 3} L${x + 34},${y + h / 2} L${x},${y + h - 3} Z`;
  if (op === "AND") {
    const flat = x + w / 2;
    return `M${x},${y} H${flat} A${h / 2},${h / 2} 0 0 1 ${flat},${y + h} H${x} Z`;
  }
  return `M${x},${y} Q${x + w * 0.3},${y + h / 2} ${x},${y + h} Q${x + w * 0.62},${y + h} ${x + w},${y + h / 2} Q${x + w * 0.62},${y} ${x},${y} Z`;
}

/** "x1", "x1 and x2". */
const listed = (names) => names.join(" and ");

/**
 * @param {Object} props See components/pictures/registry.js for the props every renderer gets.
 * @param {string} props.idPrefix Prefixes every id rendered here.
 * @param {string} props.name The visualization's name, for the diagram's label.
 * @param {Object} props.payload The Boolean Circuit payload.
 * @param {Object} props.frame The frame to draw.
 * @param {number|null} props.frameIndex The frame shown, or null before Run.
 * @param {string[]} [props.highlightIds] Gadget piece ids to mark (#239).
 * @param {Object<string, string>} [props.gadgetColors] Color mode's marks, by piece id (#239).
 */
export default function CircuitRenderer({
  idPrefix,
  name,
  payload,
  frame,
  frameIndex,
  highlightIds,
  gadgetColors,
}) {
  const gadgetOf = useGadgetMarks(highlightIds, gadgetColors);
  const boxRef = useRef(null);
  const boxWidth = useBoxWidth(boxRef);
  const layout = useMemo(() => {
    const across = layoutCircuit(payload);
    if (!boxWidth || across.width <= boxWidth) return across;
    const down = layoutCircuit(payload, true);
    const scale = ({ width, height }) => Math.min(1, boxWidth / width, DOWN_HEIGHT / height);
    return scale(down) > scale(across) ? down : across;
  }, [payload, boxWidth]);
  const [hover, setHover] = useState(null);
  const [pinned, setPinned] = useState(null);

  const plain = frameIndex === null || frameIndex === undefined;
  const values = !plain && frame?.values && typeof frame.values === "object" ? frame.values : {};
  const nodeStates = plain ? null : frame?.nodes;
  const edgeStates = plain ? null : frame?.edges;
  const focus = new Set(!plain && Array.isArray(frame?.focus) ? frame.focus : []);
  const gates = Array.isArray(payload?.gates) ? payload.gates : [];
  const inputs = Array.isArray(payload?.inputs) ? payload.inputs : [];
  const output = payload?.output;

  const pointedAt = hover ?? pinned;
  const traced = pointedAt !== null && layout.nodes.has(pointedAt) ? pointedAt : null;
  const near = traced === null ? null : new Set([traced]);
  if (near) {
    for (const edge of layout.edges) {
      if (edge.wire === traced) near.add(edge.to);
      if (edge.to === traced) near.add(edge.wire);
    }
  }
  const toggle = (id) => setPinned((current) => (current === id ? null : id));
  const pieceProps = (id) => ({
    "data-node-id": id,
    "data-state": stateOf(nodeStates, id),
    "data-value": values[id],
    "data-focus": focus.has(id) ? "true" : undefined,
    "data-traced": near ? (near.has(id) ? "trace" : "faint") : undefined,
    style: near && !near.has(id) ? { filter: FAINT_FILTER } : undefined,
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
  const outlineOf = (id) => {
    const look = nodeLook(stateOf(nodeStates, id));
    return {
      "data-body": "",
      fill: look.fill,
      stroke: traced === id ? TRACE_COLOR : look.line,
      strokeWidth: traced === id ? 3 : look.strokeWidth,
      strokeDasharray: traced === id ? undefined : look.dash,
    };
  };
  const stateWords = (id) => {
    const state = stateOf(nodeStates, id);
    return state === "Background" ? [] : [pictureStateStyle(state).legend];
  };
  const valueText = (id) => {
    const node = layout.nodes.get(id);
    const value = values[id];
    if (value === undefined) return null;
    const state = stateOf(nodeStates, id);
    const ink = value ? paletteVars.text.primary : paletteVars.text.secondary;
    return (
      <text
        x={layout.down ? node.x + 6 : node.outX + 6}
        y={layout.down ? node.outX + 10 : node.y - 11}
        data-value-text=""
        dominantBaseline="central"
        fill={state === "Background" ? ink : pictureStateStyle(state).text}
        fontFamily={MONO}
        fontSize={VALUE_SIZE}
        fontWeight={value ? 700 : 400}
        pointerEvents="none"
      >
        {value}
      </text>
    );
  };

  // The highlighted connections are drawn last, over the wires they cross.
  const edges = layout.edges
    .map((edge) => ({ ...edge, state: edge.id ? stateOf(edgeStates, edge.id) : "Background" }))
    .sort((a, b) => (a.state !== "Background") - (b.state !== "Background"));
  const lookOf = (edge) => {
    if (!near) return wireLook(values[edge.wire], edge.state);
    if (edge.wire !== traced && edge.to !== traced) return FAINT_EDGE;
    return { ...wireLook(values[edge.wire], "Background"), line: TRACE_COLOR };
  };
  const wireColor = new Map(edges.map((edge) => [edge.wire, lookOf(edge).line]));

  // Zoomed in, a step keeps the gate it evaluates, and the wires it reads, in view.
  let follow = null;
  const evaluated = [...focus].map((id) => layout.nodes.get(id)).filter(Boolean);
  if (evaluated.length) {
    const read = evaluated.flatMap((node) =>
      (node.gate?.in ?? []).map((wire) => layout.nodes.get(wire)).filter(Boolean),
    );
    const boxOf = (nodes) => {
      const [along, across] = layout.down ? ["y", "x"] : ["x", "y"];
      const start = Math.min(...nodes.map((node) => node[along])) - GATE_WIDTH / 2 - FRAME_MARGIN;
      const stop =
        Math.max(...nodes.map((node) => node[along])) + GATE_WIDTH / 2 + 2 * FRAME_MARGIN;
      const low = Math.min(...nodes.map((node) => node[across] - node.up)) - FRAME_MARGIN;
      const high = Math.max(...nodes.map((node) => node[across] + node.down)) + FRAME_MARGIN;
      return layout.down
        ? { x: low, y: start, width: high - low, height: stop - start }
        : { x: start, y: low, width: stop - start, height: high - low };
    };
    follow = {
      key: `${frameIndex}:${[...focus].join(",")}`,
      ...boxOf(evaluated),
      path: boxOf([...evaluated, ...read]),
    };
  }

  const done = gates.filter((gate) => values[gate.name] !== undefined).length;
  const result = values[output];
  const end = layout.nodes.get(OUTPUT_KEY);
  const label = `${name}: ${inputs.length} ${inputs.length === 1 ? "input" : "inputs"}, ${gates.length} ${gates.length === 1 ? "gate" : "gates"}, output ${output}${result === undefined ? "" : `, which is ${result}`}.`;

  return (
    <Box
      ref={boxRef}
      id={`${idPrefix}-circuit`}
      data-drawing-width={layout.width}
      data-direction={layout.down ? "down" : "across"}
      sx={{ width: "100%", minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}
    >
      <DiagramZoom
        idPrefix={idPrefix}
        label={label}
        drawing={layout}
        resetOn={[payload, layout.down]}
        follow={follow}
        readableScale={READABLE_SCALE}
      >
        <g data-layer="wires" pointerEvents="none">
          {edges.map((edge) => {
            const look = lookOf(edge);
            return (
              <g
                key={edge.id ?? OUTPUT_KEY}
                data-edge-id={edge.id ?? undefined}
                data-output-wire={edge.id ? undefined : ""}
                data-state={edge.state}
                data-value={values[edge.wire]}
              >
                {edge.id && (
                  <GadgetUnderlay
                    id={edge.id}
                    color={gadgetOf(edge.id)}
                    d={edge.d}
                    width={look.width}
                  />
                )}
                <path
                  d={edge.d}
                  fill="none"
                  stroke={look.line}
                  strokeWidth={look.width}
                  strokeDasharray={look.dash}
                  strokeLinejoin="round"
                />
              </g>
            );
          })}
          {layout.dots.map((dot) => (
            <circle
              key={`${dot.wire}:${dot.x}:${dot.y}`}
              cx={dot.x}
              cy={dot.y}
              r={3.4}
              data-split={dot.wire}
              fill={wireColor.get(dot.wire)}
            />
          ))}
        </g>
        <g data-layer="nodes">
          {inputs.map((id) => {
            const node = layout.nodes.get(id);
            const box = {
              x: node.x - node.width / 2,
              y: node.y - INPUT_HEIGHT / 2,
              width: node.width,
              height: INPUT_HEIGHT,
              rx: 7,
            };
            const said = values[id] === undefined ? "no value yet" : `set to ${values[id]}`;
            return (
              // biome-ignore lint/a11y/useSemanticElements: an SVG group can't be a <button>.
              <g
                key={id}
                {...pieceProps(id)}
                aria-label={[`Input ${id}`, said, ...stateWords(id)].join(", ")}
              >
                <rect {...box} {...outlineOf(id)} />
                <GadgetRect id={id} color={gadgetOf(id)} {...box} />
                <text
                  x={node.x}
                  y={node.y}
                  data-label=""
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={nodeLook(stateOf(nodeStates, id)).ink}
                  fontFamily={MONO}
                  fontSize={INPUT_SIZE}
                  pointerEvents="none"
                >
                  {id}
                </text>
                {valueText(id)}
              </g>
            );
          })}
          {gates.map((gate) => {
            const id = gate.name;
            const node = layout.nodes.get(id);
            const left = node.x - GATE_WIDTH / 2;
            const top = node.y - GATE_HEIGHT / 2;
            const lines = gateLabel(gate, layout.down);
            const said = values[id] === undefined ? "not evaluated yet" : `gives ${values[id]}`;
            return (
              // biome-ignore lint/a11y/useSemanticElements: an SVG group can't be a <button>.
              <g
                key={id}
                {...pieceProps(id)}
                data-op={gate.op}
                aria-label={[
                  `${gate.op} gate ${id}`,
                  `reads ${listed(gate.in)}`,
                  said,
                  ...stateWords(id),
                ].join(", ")}
              >
                <g transform={layout.down ? `rotate(90 ${node.x} ${node.y})` : undefined}>
                  <path d={gatePath(gate.op, left, top)} {...outlineOf(id)} />
                  {gate.op === "NOT" && (
                    <circle cx={left + 38} cy={node.y} r={4} {...outlineOf(id)} />
                  )}
                  <GadgetRect
                    id={id}
                    color={gadgetOf(id)}
                    x={left}
                    y={top}
                    width={GATE_WIDTH}
                    height={GATE_HEIGHT}
                    rx={7}
                  />
                </g>
                {lines.map((line, k) => (
                  <text
                    key={line}
                    x={layout.down ? node.x + GATE_HEIGHT / 2 + LABEL_GAP : node.x}
                    y={layout.down ? node.y + (k - 0.5) * LABEL_LEADING : top - 9}
                    data-label=""
                    textAnchor={layout.down ? "start" : "middle"}
                    dominantBaseline="central"
                    fill={paletteVars.text.secondary}
                    fontFamily={MONO}
                    fontSize={LABEL_SIZE}
                    pointerEvents="none"
                  >
                    {line}
                  </text>
                ))}
                {valueText(id)}
              </g>
            );
          })}
          {end && (
            <g data-output={output} pointerEvents="none">
              <path
                d={
                  layout.down
                    ? `M${end.x},${end.pinX} l-5,-9 h10 z`
                    : `M${end.pinX},${end.y} l-9,-5 v10 z`
                }
                fill={wireColor.get(output)}
                stroke="none"
              />
              <text
                x={layout.down ? end.x : end.pinX + 6}
                y={layout.down ? end.pinX + 10 : end.y}
                textAnchor={layout.down ? "middle" : "start"}
                dominantBaseline="central"
                fill={paletteVars.text.secondary}
                fontFamily={MONO}
                fontSize={LABEL_SIZE}
              >
                output
              </text>
            </g>
          )}
        </g>
      </DiagramZoom>
      {Object.keys(values).length > 0 && (
        <StepFact id={`${idPrefix}-summary`} data={{ "data-evaluated": done }}>
          {`${done} of ${gates.length} gates evaluated, output ${output}: ${result ?? "not yet"}`}
        </StepFact>
      )}
    </Box>
  );
}

/**
 * The Legend's entries for what a Boolean Circuit draws besides states: a wire carrying 1 or 0,
 * and the dot where one wire splits.
 * @returns {Array<{key: string, text: string, swatch: Object}>}
 */
export function circuitAnnotations(payload, frames) {
  const values = (Array.isArray(frames) ? frames : []).flatMap((frame) =>
    Object.values(frame?.values ?? {}),
  );
  const entries = [];
  for (const [value, text] of [
    [1, "Wire carrying 1 (True)"],
    [0, "Wire carrying 0 (False)"],
  ]) {
    if (values.includes(value)) {
      const { line, width, dash } = WIRE_LOOKS[value];
      entries.push({
        key: `wire${value}`,
        text,
        swatch: { kind: "line", color: line, width, dash },
      });
    }
  }
  if (layoutCircuit(payload).dots.length) {
    entries.push({
      key: "split",
      text: "Dot (one wire splitting; wires that cross without one don't touch)",
      swatch: { kind: "text", text: "●" },
    });
  }
  return entries;
}
