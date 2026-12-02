// components/pictures/ReductionView.js
//
// #215: the Reduction View. The instance you gave on the left, the instance the reduction builds
// on the right (stacked on a phone, or while a panel is open), each drawn by the renderer its
// picture type already has (./registry.js), so every picture type works on either side. One
// list of frames walks three phases, Build, Solve and Map back (the design mockup's Reduction
// tab and ReduxISU/Redux's PICTURE-TYPES.md, "Reduction"); the shared step controls under the
// picture walk it, and ReductionPhaseBar above them names the phase and jumps to one.
//
// What this file adds on top of the two pictures, all through the `data-*-id` attributes every
// renderer already marks its pieces with (lib/reductionView.js PIECE_ID_ATTRIBUTES), so no
// renderer knows about the view:
//   - During Build, the target pieces not built yet are hidden in place (`visibility: hidden`),
//     so the layout is the finished target's from the first step and nothing moves.
//   - Gadget links. Hovering, focusing or tapping a piece on either side marks every piece the
//     gadgets that name it name, on both sides, in the gadget gold (`viz.gadget`, the color the
//     Result panel's Gadgets rows use), and fades the rest by color (grayscale, the renderers' own
//     trace fade), never by opacity. A tap pins the link until the same piece is tapped again,
//     empty space is tapped, or Escape is pressed. A Gadgets row hovered in the Result panel
//     draws its gadget the same way. A line under the pictures says what is linked, in words, so
//     the link is not told by color alone and a screen reader hears it.
//   - Each side's Visualization Type dropdown (ReduxISU/Redux#912) at the pane's top right, as in
//     the two-pane layout. Choosing another picture asks Redux again (components/workbench/
//     Workbench.js); while it does, both panes say so instead of showing the old pictures. A
//     target picture that lacks the pieces the build adds (buildReveal "whole") is shown whole
//     during Build, with a line saying so.
//
// #303 stage 2 (Board G): the two panes are laid out by ../workbench/PaneGrid.js, as Reduce's
// panes are before a view arrives: each with its label row, its Picture menu, its own zoom
// buttons and Full screen, the header rows lined up across both, an arrow between them, stacked
// at 900 px and narrower. `only` shows one pane alone (its Full screen). Reduce's first step
// passes a view cut to its Build frames (lib/reductionView.js buildOnlyView); Solve and Map back
// come with the Solve step.
//
// The build and fade marks are data attributes set on the renderers' own elements after React
// draws them (and again whenever a renderer adds elements of its own, through a
// MutationObserver), styled by this component's stylesheet. React never sets those attributes, so
// it never clears them.
//
// #239: the gadget marks themselves are drawn by the renderers (gadgetRings.js), from the
// `highlightIds` and `gadgetColors` each pane passes down: a ring around a node or a box, a band
// under an edge. A Plain / Color switch beside the line under the pictures picks how:
//   - Plain marks the linked pieces in the gadget gold while something is pointed at.
//   - Color gives every gadget its own color (lib/gadgets.js gadgetColorMap, cycling
//     GADGET_PALETTE) on both sides all the time, so a piece and what it became match by eye;
//     pointing still fades what is not linked.
// The choice is kept for the viewer (hooks/useGadgetColorMode.js). During Build the caption lists
// the gadgets the step made, in plain words, and the step's bound when it sets one. A dashed
// "Rule says no" line is a piece too (lib/reductionView.js gives it to its edge rule). A picture
// that draws none of the pieces a side's gadgets name (a Search Tree) says links can't be shown.
//
// #303 (Board G polish): in the workbench the step's caption goes under the step controls, and
// the Plain / Color switch with the line saying what is linked goes to the Gadgets section at the
// bottom of the page (./secondarySlots.js); outside it they stay under the pictures.

import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { GADGET_EMPTY_SIDE } from "../../data/gadgetKinds";
import { useGadgetKinds } from "../../hooks/useGadgetKinds";
import { describeGadget, gadgetColorMap, gadgetIdName, gadgetKindWord } from "../../lib/gadgets";
import { revealScroll, routeFades, routeStops, stopLabel } from "../../lib/reductionChain";
import {
  eventWord,
  linkedPieces,
  PIECE_SELECTOR,
  paneFrame,
  phaseStarts,
  pieceIdOf,
  pieceNamer,
  placeInPhase,
  REDUCTION_PHASES,
  sideLinkable,
  unbuiltIds,
} from "../../lib/reductionView";
import { hiddenScrollbarSx, paletteVars } from "../theme";
import { COMPACT_MEDIA, pictureCardSx } from "../workbench/layout";
import { PaneGrid, PaneSection } from "../workbench/PaneGrid";
import { GADGET_PALETTE } from "./gadgetRings";
import { FAINT_FILTER, PictureToggle } from "./graphPieces";
import PictureCanvas from "./PictureCanvas";
import { AtBottom, InSlot, SecondarySlots, StepTextSlot } from "./secondarySlots";

const ARROW = "↦";
const GADGET_RING = paletteVars.viz.gadget;

/** The Plain / Color switch's choices (#239). */
const MARK_MODES = [
  { value: "plain", label: "Plain" },
  { value: "color", label: "Color" },
];

/** How many of a step's gadgets the caption lists before "and n more". */
const STEP_GADGET_LIMIT = 4;

const LINKS_UNAVAILABLE =
  "Gadget links can't be shown on this picture: it doesn't draw the pieces the gadgets name.";

/** Why a Search Tree side shows no links: it draws a solver's choices, not the instance's pieces. */
const TREE_LINKS_UNAVAILABLE =
  "A search tree draws the solver's choices, not the instance's pieces, so pieces don't link into it.";

function setMark(element, name, value) {
  if (value === null) {
    if (element.hasAttribute(name)) element.removeAttribute(name);
  } else if (element.getAttribute(name) !== value) {
    element.setAttribute(name, value);
  }
}

/**
 * Marks a pane's pieces: `data-rv-built="no"` on the ones not built yet, and, while a link is
 * shown, `data-rv-link` "hot" on the linked ones and "faint" on the rest (dashed missing lines
 * included). A faded piece that holds
 * a linked one (a clause around its literals) is left unfaded, so the linked one keeps its colors.
 * The pane itself gets the counts, for the tests and for anyone reading the DOM.
 */
function markPieces(root, hidden, hot) {
  if (!root) return;
  let hotCount = 0;
  let hiddenCount = 0;
  const pieces = root.querySelectorAll(PIECE_SELECTOR);
  for (const element of pieces) {
    const id = pieceIdOf(element);
    const isHidden = hidden.has(id);
    if (isHidden) hiddenCount += 1;
    setMark(element, "data-rv-built", isHidden ? "no" : null);
    let link = null;
    if (hot && !isHidden) {
      link = hot.has(id) ? "hot" : "faint";
      if (link === "hot") hotCount += 1;
    }
    setMark(element, "data-rv-link", link);
  }
  // A picture's dashed "missing" lines without an id of their own (two ends) fade with the rest
  // while a link is shown. ("Rule says no" lines have ids, #239, and are pieces above.)
  for (const element of root.querySelectorAll("[data-phantom]:not([data-phantom-id])")) {
    setMark(element, "data-rv-link", hot ? "faint" : null);
  }
  // A gadget mark a renderer draws beside its piece rather than inside it (a band under an
  // edge drawn as a bare path) follows its piece: hidden while the piece is, faded with it.
  for (const element of root.querySelectorAll("[data-gadget-ring]")) {
    if (element.parentElement?.closest(PIECE_SELECTOR)) continue;
    const id = element.getAttribute("data-gadget-ring");
    const isHidden = hidden.has(id);
    setMark(element, "data-rv-built", isHidden ? "no" : null);
    setMark(element, "data-rv-link", hot && !isHidden && !hot.has(id) ? "faint" : null);
  }
  if (hot) {
    for (const element of root.querySelectorAll('[data-rv-link="hot"]')) {
      let holder = element.parentElement?.closest('[data-rv-link="faint"]');
      while (holder && root.contains(holder)) {
        holder.removeAttribute("data-rv-link");
        holder = holder.parentElement?.closest('[data-rv-link="faint"]');
      }
    }
  }
  root.setAttribute("data-hidden-count", String(hiddenCount));
  root.setAttribute("data-linked-count", hot ? String(hotCount) : "0");
}

/**
 * One side of the view: its header (label row, Picture menu, zoom, Full screen; #303 stage 2,
 * ../workbench/PaneGrid.js) and its picture, drawn by the picture type's own renderer, with the
 * build and link marks on top.
 */
/** A pane's label row with its Problem part naming `problem`, the problem the view drew. */
function namedParts(parts, problem) {
  const named = { k: "Problem", v: problem };
  if (!parts) return [named];
  return parts.map((part) => (part.k === "Problem" ? named : part));
}

function ReductionPane({
  idPrefix,
  which,
  parts,
  typeControl,
  full,
  paneHidden,
  loading,
  note,
  type,
  payload,
  name,
  frame,
  frames,
  frameIndex,
  hidden,
  hot,
  gadgetColors,
  onPoint,
}) {
  const ref = useRef(null);
  // The renderer draws the marks (#239): the linked pieces while a link is shown.
  const highlightIds = useMemo(() => (hot ? [...hot] : undefined), [hot]);
  const marks = useRef({ hidden, hot });

  // After every draw, and whenever a renderer adds elements of its own between draws.
  useLayoutEffect(() => {
    marks.current = { hidden, hot };
    markPieces(ref.current, hidden, hot);
  });
  useEffect(() => {
    const root = ref.current;
    if (!root || typeof MutationObserver === "undefined") return undefined;
    const observer = new MutationObserver(() =>
      markPieces(root, marks.current.hidden, marks.current.hot),
    );
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  const pieceAt = (target) => {
    const element = target instanceof Element ? target.closest(PIECE_SELECTOR) : null;
    if (!element || !ref.current?.contains(element)) return null;
    if (element.getAttribute("data-rv-built") === "no") return null;
    return pieceIdOf(element);
  };

  return (
    <PaneSection
      id={idPrefix}
      which={which}
      parts={parts}
      typeControl={typeControl}
      full={full}
      hidden={paneHidden}
      note={
        note && !loading ? (
          <Box component="span" id={`${idPrefix}-note`}>
            {note}
          </Box>
        ) : null
      }
    >
      {loading ? (
        <Box
          id={idPrefix}
          data-pane={which}
          data-loading="true"
          role="status"
          sx={{
            ...pictureCardSx,
            minHeight: 320,
            flexDirection: "row",
            alignItems: "center",
            gap: 1.5,
            color: "text.secondary",
          }}
        >
          <CircularProgress size={18} aria-hidden="true" />
          {loading}
        </Box>
      ) : (
        <Box
          ref={ref}
          id={idPrefix}
          data-pane={which}
          data-picture-type={type}
          onPointerOver={(event) => {
            if (event.pointerType === "mouse") onPoint(which, pieceAt(event.target), "hover");
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") onPoint(which, null, "hover");
          }}
          onFocus={(event) => onPoint(which, pieceAt(event.target), "focus")}
          onBlur={() => onPoint(which, null, "focus")}
          onClick={(event) => onPoint(which, pieceAt(event.target), "tap")}
          onKeyDown={(event) => {
            if (event.key === "Escape") onPoint(which, null, "clear");
          }}
          sx={{
            // #303: the picture's card, filling the pane's picture area so both panes' cards are
            // one height, the picture centered in it (../workbench/layout.js pictureCardSx).
            ...pictureCardSx,
            [COMPACT_MEDIA]: { p: 1 },
            "& [data-rv-built='no']": { visibility: "hidden" },
            "& [data-rv-link='faint']": {
              filter: `${FAINT_FILTER} !important`,
            },
          }}
        >
          <PictureCanvas
            idPrefix={`${idPrefix}-frames`}
            name={name}
            type={type}
            payload={payload}
            frame={frame}
            frameIndex={frameIndex}
            frameCount={frames.length}
            frames={frames}
            showCaption={false}
            highlightIds={highlightIds}
            gadgetColors={gadgetColors}
            boxSoFar
          />
        </Box>
      )}
    </PaneSection>
  );
}

/**
 * The phase bar: "1 · Build", "2 · Solve", "3 · Map back", the current one marked. Each jumps to
 * its phase's first step. Sits with the step controls, as the mockup's stepper has it. #303: it
 * sits right above them, always shown, so the reader sees which stage the algorithm is in as the
 * steps play; the phase holding the step on screen is `aria-current="step"` and drawn as the
 * soft brand button (`brand.soft` fill, `brand.softLine` outline), the others plain.
 * @param {Object} props
 * @param {string} props.idPrefix
 * @param {Object[]} props.frames The view's frames.
 * @param {number} props.frameIndex The step on screen.
 * @param {(index: number) => void} props.onStepChange
 * @param {Array<{key: string, label: string, about: string}>} [props.phases] The phases to list
 *   (a chain's earlier hop has its handoff in place of Solve: lib/reductionView.js
 *   chainHopPhases); left out, a reduction's three.
 */
export function ReductionPhaseBar({
  idPrefix,
  frames,
  frameIndex,
  onStepChange,
  phases = REDUCTION_PHASES,
}) {
  const starts = phaseStarts(frames);
  const current = frames[frameIndex]?.phase ?? null;
  // #303: the step's place in its phase ("3 of 8"), said on the marked phase (the step bar's
  // line no longer repeats "Build 3 of 8").
  const place = current ? placeInPhase(frames, frameIndex) : null;
  return (
    <Box
      id={idPrefix}
      role="group"
      aria-label="Reduction phases"
      data-current-phase={current ?? undefined}
      sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center", minWidth: 0 }}
    >
      {phases.map((phase, index) => {
        const start = starts[phase.key];
        const here = phase.key === current;
        return (
          <Box
            key={phase.key}
            component="button"
            type="button"
            id={`${idPrefix}-${phase.key}`}
            data-phase={phase.key}
            aria-current={here ? "step" : undefined}
            disabled={start === undefined}
            title={phase.about}
            onClick={() => onStepChange(start)}
            sx={{
              minHeight: 44,
              px: 1.5,
              borderRadius: "999px",
              border: "1px solid",
              borderColor: here ? "brand.softLine" : "border.main",
              boxShadow: here ? `inset 0 0 0 1px ${paletteVars.brand.softLine}` : "none",
              backgroundColor: here ? "brand.soft" : "surface.main",
              color: here ? "brand.onSoft" : "text.secondary",
              fontFamily: "inherit",
              fontSize: "0.8125rem",
              fontWeight: here ? 700 : 500,
              cursor: "pointer",
              "&:disabled": { cursor: "not-allowed", color: "text.disabled" },
            }}
          >
            {`${index + 1} · ${phase.label}`}
            {here && place && (
              <Box component="span" id={`${idPrefix}-place`} sx={{ fontWeight: 500 }}>
                {` · ${place.index + 1} of ${place.count}`}
              </Box>
            )}
          </Box>
        );
      })}
    </Box>
  );
}

/** How wide each edge's fade is, and how far a stop scrolled into view stays clear of it. */
const ROUTE_FADE_PX = 32;

/** One stop's pill, current or not (the hidden copy that measures the route draws it too). */
function routeStopSx(here) {
  return {
    minHeight: 44,
    px: 1.5,
    borderRadius: "999px",
    border: "1px solid",
    borderColor: here ? "brand.softLine" : "border.main",
    boxShadow: here ? `inset 0 0 0 1px ${paletteVars.brand.softLine}` : "none",
    backgroundColor: here ? "brand.soft" : "surface.main",
    color: here ? "brand.onSoft" : "text.secondary",
    fontFamily: "inherit",
    fontSize: "0.8125rem",
    fontWeight: here ? 700 : 500,
    whiteSpace: "nowrap",
    cursor: "pointer",
  };
}

const routeArrowSx = { color: "text.secondary", fontSize: "1rem", flex: "none" };

/** Whether the reader asked for less motion. */
function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

/**
 * A chain's header (lib/reductionChain.js), above its pictures: the chain named problem by
 * problem ("Exact Cover → Subset Sum → Partition"), then its stops as one route on one line,
 * arrows between them: a button per step ("1 · Exact Cover → Subset Sum") and, last, "Start and
 * end" (the first problem beside the last). The stop drawn now is marked (`aria-current="step"`,
 * the soft brand button, as the phase bar marks its phase); each jumps to its first frame.
 *
 * A route too long for its line scrolls sideways (trackpad, Shift and the wheel, touch, or Tab
 * through the stops), with no scrollbar: an edge with stops out of sight fades into the
 * workspace's surface color instead (the background fades over the stops; no text is made
 * see-through). Then every stop but the one on screen takes its compact label ("3 → Weighted
 * Cut"), its full one staying its accessible name. The stop on screen is scrolled into view
 * whenever it changes (smoothly, unless the reader asked for less motion) and, at once, when the
 * header first shows. Whether the full route fits is measured on a hidden copy with every label
 * full, so the choice does not flip as labels shorten.
 * @param {Object} props
 * @param {string} props.idPrefix
 * @param {string} props.title
 * @param {Array<{from: string, to: string}>} props.hops
 * @param {number} props.current The stop drawn now: a hop's index, or `hops.length` for Start and
 *   end.
 * @param {(stop: number) => void} props.onHop
 * @param {boolean} [props.summaryReady] #326: false until Solve, when Start and end (the answer
 *   carried back) has nothing to show yet; its stop is disabled and says why.
 */
export function ReductionChainHeader({
  idPrefix,
  title,
  hops,
  current,
  onHop,
  summaryReady = true,
}) {
  const stops = useMemo(() => routeStops(hops), [hops]);
  const scrollerRef = useRef(null);
  const measureRef = useRef(null);
  const [compact, setCompact] = useState(false);
  const [fades, setFades] = useState({ left: false, right: false });
  const shownOnce = useRef(false);

  // Whether the full route fits, and which edges fade: again on every resize.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const measure = measureRef.current;
    if (!scroller || !measure) return undefined;
    const update = () => {
      setCompact(measure.offsetWidth > scroller.clientWidth);
      setFades(routeFades(scroller));
    };
    update();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [stops]);

  // The stop on screen, into view: at once the first time, smoothly after.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const item = scroller?.querySelector(`[data-stop="${current + 1}"]`)?.parentElement;
    if (!scroller || !item) return;
    const left = revealScroll({
      itemLeft: item.offsetLeft,
      itemWidth: item.offsetWidth,
      scrollLeft: scroller.scrollLeft,
      clientWidth: scroller.clientWidth,
      margin: ROUTE_FADE_PX,
    });
    const instant = !shownOnce.current || prefersReducedMotion();
    shownOnce.current = true;
    if (left !== null) {
      if (typeof scroller.scrollTo === "function") {
        scroller.scrollTo({ left, behavior: instant ? "auto" : "smooth" });
      } else {
        scroller.scrollLeft = left;
      }
    }
    setFades(routeFades(scroller));
  }, [current, compact]);

  const fadeSx = (side) => ({
    position: "absolute",
    top: 0,
    bottom: 0,
    [side]: 0,
    width: ROUTE_FADE_PX,
    pointerEvents: "none",
    background: `linear-gradient(to ${side === "left" ? "right" : "left"}, ${paletteVars.surface.main}, transparent)`,
  });

  return (
    <Box
      id={idPrefix}
      data-current-hop={current + 1}
      data-hop-count={hops.length}
      data-summary={current === hops.length ? "true" : "false"}
      sx={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}
    >
      <Box id={`${idPrefix}-title`} sx={{ fontSize: "0.9375rem", fontWeight: 700 }}>
        {title}
      </Box>
      <Box
        id={`${idPrefix}-route`}
        data-compact={compact ? "true" : "false"}
        data-fade-left={fades.left ? "true" : "false"}
        data-fade-right={fades.right ? "true" : "false"}
        sx={{ position: "relative", minWidth: 0, overflow: "hidden" }}
      >
        <Box
          ref={scrollerRef}
          component="ol"
          id={`${idPrefix}-stops`}
          aria-label={`Chain route: ${stops.map((stop) => stop.full).join(", then ")}`}
          onScroll={(event) => setFades(routeFades(event.currentTarget))}
          sx={{
            listStyle: "none",
            m: 0,
            // Room for each stop's focus ring, which the scrolling line would otherwise clip.
            p: "6px",
            display: "flex",
            flexWrap: "nowrap",
            gap: 1,
            alignItems: "center",
            minWidth: 0,
            overflowX: "auto",
            overflowY: "hidden",
            position: "relative",
            // A stop focused by Tab scrolls clear of the fades too.
            scrollPaddingInline: `${ROUTE_FADE_PX}px`,
            ...hiddenScrollbarSx,
          }}
        >
          {stops.map((stop, index) => {
            const here = index === current;
            const waiting = stop.summary && !summaryReady;
            return (
              <Box
                component="li"
                key={stop.full}
                sx={{ display: "flex", alignItems: "center", gap: 1, flex: "none" }}
              >
                <Box
                  component="button"
                  type="button"
                  id={stop.summary ? `${idPrefix}-summary` : `${idPrefix}-hop-${index + 1}`}
                  data-stop={index + 1}
                  aria-current={here ? "step" : undefined}
                  aria-label={stop.full}
                  title={waiting ? "Press Solve to carry the answer back first" : stop.title}
                  disabled={waiting}
                  onClick={() => onHop(index)}
                  sx={{
                    ...routeStopSx(here),
                    "&:disabled": { cursor: "not-allowed", color: "text.disabled" },
                  }}
                >
                  {stopLabel(stop, { compact, current: here })}
                </Box>
                {index < stops.length - 1 && (
                  <Box component="span" aria-hidden="true" sx={routeArrowSx}>
                    →
                  </Box>
                )}
              </Box>
            );
          })}
        </Box>
        {fades.left && <Box id={`${idPrefix}-fade-left`} aria-hidden="true" sx={fadeSx("left")} />}
        {fades.right && (
          <Box id={`${idPrefix}-fade-right`} aria-hidden="true" sx={fadeSx("right")} />
        )}
        {/* The full route, every label full and bold, out of sight: whether it fits. */}
        <Box
          ref={measureRef}
          aria-hidden="true"
          sx={{
            position: "absolute",
            top: 0,
            left: 0,
            visibility: "hidden",
            pointerEvents: "none",
            width: "max-content",
            display: "flex",
            gap: 1,
            p: "6px",
            alignItems: "center",
          }}
        >
          {stops.map((stop, index) => (
            <Box key={stop.full} sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Box
                component="span"
                sx={{ ...routeStopSx(true), display: "inline-flex", alignItems: "center" }}
              >
                {stop.full}
              </Box>
              {index < stops.length - 1 && (
                <Box component="span" sx={routeArrowSx}>
                  →
                </Box>
              )}
            </Box>
          ))}
        </Box>
      </Box>
    </Box>
  );
}

/**
 * The gadgets a build step made (`frame.gadgets`, indexes into the view's gadgets), in plain
 * words (#239), with the step's bound when it sets one (`frame.bound`: Clique's K). In Color mode
 * each gadget carries its color.
 */
function StepGadgets({ id, frame, gadgets, describe, colors, kindWord }) {
  const made = (Array.isArray(frame.gadgets) ? frame.gadgets : [])
    .map((index) => gadgets[index])
    .filter(Boolean);
  const hasBound =
    (typeof frame.bound === "number" && Number.isFinite(frame.bound)) ||
    (typeof frame.bound === "string" && frame.bound.trim() !== "");
  if (frame.phase !== "build" || (made.length === 0 && !hasBound)) return null;
  const shown = made.slice(0, STEP_GADGET_LIMIT);
  const more = made.length - shown.length;
  return (
    <Box
      id={id}
      data-gadget-count={made.length}
      sx={{
        flexBasis: "100%",
        display: "flex",
        flexDirection: "column",
        gap: 0.5,
        fontSize: "0.8125rem",
      }}
    >
      {hasBound && (
        <Box id={`${id}-bound`} data-bound={String(frame.bound)}>
          <Box component="span" sx={{ fontWeight: 700 }}>
            Bound:
          </Box>{" "}
          {String(frame.bound)}
        </Box>
      )}
      {made.length > 0 && (
        <>
          <Box component="span" id={`${id}-label`} sx={{ fontWeight: 700 }}>
            {`This step made ${made.length === 1 ? "1 gadget" : `${made.length} gadgets`}:`}
          </Box>
          <Box
            component="ul"
            aria-labelledby={`${id}-label`}
            sx={{ m: 0, pl: 2.5, display: "flex", flexDirection: "column", gap: 0.25 }}
          >
            {shown.map((gadget) => {
              const color = colors?.get(gadget.index) ?? null;
              return (
                <Box
                  component="li"
                  key={gadget.index}
                  data-gadget-index={gadget.index}
                  data-gadget-color={color ?? undefined}
                  sx={{ overflowWrap: "anywhere" }}
                >
                  {color && (
                    <Box
                      component="span"
                      aria-hidden="true"
                      sx={{
                        display: "inline-block",
                        width: 10,
                        height: 10,
                        mr: 0.75,
                        borderRadius: "50%",
                        border: `3px solid ${color}`,
                        boxSizing: "border-box",
                        verticalAlign: "-1px",
                      }}
                    />
                  )}
                  {`${capitalize(kindWord(gadget.kind) ?? "gadget")}: ${describe(gadget)}`}
                </Box>
              );
            })}
          </Box>
          {more > 0 && (
            <Box component="span" id={`${id}-more`} sx={{ color: "text.secondary" }}>
              {`and ${more} more (the Result panel's Gadgets list has them all).`}
            </Box>
          )}
        </>
      )}
    </Box>
  );
}

function capitalize(text) {
  return text ? `${text[0].toUpperCase()}${text.slice(1)}` : text;
}

/**
 * The step's caption: what happened, and the verdict at the end. #303: the phase and the step's
 * place in it ("Build 3 of 8") moved to the phase bar's marked phase (ReductionPhaseBar), so the
 * caption reads after the step bar's "Step N of M:".
 */
function ReductionCaption({ id, frames, frameIndex, gadgets, describe, colors, kindWord }) {
  const frame = frames[frameIndex];
  if (!frame) return null;
  const word = eventWord(frame.phase, frame.event);
  const verdict =
    typeof frame.ok === "boolean" ? (frame.ok ? "Verdict: yes" : "Verdict: no") : null;
  return (
    <Box
      id={id}
      aria-live="polite"
      data-phase={frame.phase}
      data-event={frame.event ?? ""}
      sx={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "baseline",
        gap: "4px 10px",
        fontSize: "0.875rem",
        color: "text.primary",
      }}
    >
      {word && (
        <Box component="span" id={`${id}-event`} sx={{ fontWeight: 700 }}>
          {word}
        </Box>
      )}
      <Box component="span" id={`${id}-text`}>
        {frame.caption}
      </Box>
      {verdict && (
        <Box
          component="span"
          id={`${id}-verdict`}
          sx={{ fontWeight: 700, color: frame.ok ? "success.light" : "error.light" }}
        >
          {verdict}
        </Box>
      )}
      <StepGadgets
        id={`${id}-gadgets`}
        frame={frame}
        gadgets={gadgets}
        describe={describe}
        colors={colors}
        kindWord={kindWord}
      />
    </Box>
  );
}

function listNames(ids, nameOf, limit = 6) {
  const names = [...ids].map(nameOf);
  if (names.length <= limit) return names.join(", ");
  return `${names.slice(0, limit).join(", ")} and ${names.length - limit} more`;
}

/**
 * @param {Object} props
 * @param {string} props.idPrefix Prefixes every id rendered here.
 * @param {ReturnType<typeof import("../../lib/reductionView").normalizeReductionView>} props.view
 * @param {number} props.frameIndex The step on screen.
 * @param {{source?: Array<{k: string, v: string}>, target?: Array<{k: string, v: string}>}}
 *   [props.labels] #303 stage 2: each pane's label row (../workbench/PaneGrid.js); left out,
 *   "PROBLEM <name>". Its Problem part names the problem the view drew.
 * @param {{source?: Object|null, target?: Object|null}} [props.full] Each pane's own Full
 *   screen button (`{id, on, onToggle}`).
 * @param {"source"|"target"|null} [props.only] The pane on full screen alone.
 * @param {{sourceIds: string[], targetIds: string[]}|null} [props.activeGadget] The gadget a
 *   Gadgets row in the Result panel is pointing at, drawn when no piece is.
 * @param {{source?: import("react").ReactNode, target?: import("react").ReactNode}} [props.typeControls]
 *   Each side's Visualization Type dropdown, drawn at the pane's top right.
 * @param {string|null} [props.loading] Said in both panes, in place of the pictures, while
 *   another picture is being drawn (`view` is then the one before it, for the titles).
 * @param {"plain"|"color"} [props.colorMode] How gadgets are marked (#239): Plain, in the gadget
 *   gold while pointed at, or Color, each gadget in its own color all the time.
 * @param {(mode: "plain"|"color") => void} [props.onColorMode] The Plain / Color switch.
 */
export default function ReductionView({
  idPrefix,
  view,
  frameIndex,
  activeGadget = null,
  typeControls = {},
  labels = {},
  full = {},
  only = null,
  loading = null,
  colorMode = "plain",
  onColorMode = null,
}) {
  const stepTextSlot = useContext(StepTextSlot);
  const secondarySlots = useContext(SecondarySlots);
  const { kinds: gadgetKinds } = useGadgetKinds();
  // A gadget kind as a word ("edge rule"), from the backend's list; null until it has loaded.
  const kindWord = (kind) => gadgetKindWord(kind, gadgetKinds);
  const { source, target, gadgets } = view;
  const sourceFrames = useMemo(
    () => view.frames.map((frame) => paneFrame(frame, "source", source.type)),
    [view, source.type],
  );
  const targetFrames = useMemo(
    () => view.frames.map((frame) => paneFrame(frame, "target", target.type)),
    [view, target.type],
  );
  const names = useMemo(() => {
    const sourceName = pieceNamer(source.payload);
    const targetName = pieceNamer(target.payload);
    // A "Rule says no" pair (#239) is not in the payload: it reads by its two ends.
    const pairs = new Map();
    for (const viewFrame of view.frames) {
      for (const pair of Array.isArray(viewFrame.target?.skipped) ? viewFrame.target.skipped : []) {
        if (typeof pair?.id === "string") pairs.set(pair.id, pair);
      }
    }
    return {
      source: (id) => gadgetIdName(id, sourceName, null),
      target: (id) => {
        const pair = pairs.get(id);
        if (pair) return `unjoined pair ${targetName(pair.a)}–${targetName(pair.b)}`;
        return gadgetIdName(id, targetName, null);
      },
    };
  }, [view, source.payload, target.payload]);
  const describe = (gadget) => describeGadget(gadget, names, GADGET_EMPTY_SIDE).sentence;
  // Color mode's colors (#239): by piece on each side, and by gadget for the lists.
  const colors = useMemo(
    () => (colorMode === "color" ? gadgetColorMap(gadgets, GADGET_PALETTE) : null),
    [colorMode, gadgets],
  );
  // A side whose picture draws none of its gadgets' pieces (a Search Tree) can't show links.
  const linkable = useMemo(
    () => ({ source: sideLinkable(view, "source"), target: sideLinkable(view, "target") }),
    [view],
  );
  const index = Math.min(Math.max(frameIndex, 0), view.frames.length - 1);
  const frame = view.frames[index];
  const hiddenTarget = useMemo(() => unbuiltIds(view, frame), [view, frame]);
  // A target picture without the build's pieces is shown whole while it is built (#912).
  let targetNote = null;
  if (frame.phase === "build" && target.buildReveal === "whole") {
    targetNote =
      target.type === "SearchTree"
        ? "The search tree grows when the solver runs, in Solve."
        : "This picture can't show the target piece by piece, so it shows it whole while it is built.";
  }
  const noneHidden = useMemo(() => new Set(), []);
  const unlinkedTree = (which) =>
    gadgets.length > 0 && !linkable[which] && view[which].type === "SearchTree";
  const linkNote = (which) => (gadgets.length > 0 && !linkable[which] ? LINKS_UNAVAILABLE : null);
  const joinNotes = (...notes) => notes.filter(Boolean).join(" ") || null;

  // What is pointed at: hovered or focused (`hover`), or tapped (`pinned`, kept until tapped
  // again). The hover wins while there is one, as the renderers' own traces do.
  const [hover, setHover] = useState(null);
  const [pinned, setPinned] = useState(null);
  function point(which, id, how) {
    if (how === "clear") {
      setHover(null);
      setPinned(null);
    } else if (how === "tap") {
      setPinned((current) =>
        id === null || (current?.which === which && current.id === id) ? null : { which, id },
      );
    } else {
      setHover(id === null ? null : { which, id });
    }
  }
  const pointer = hover ?? pinned;

  let link = null;
  if (pointer) {
    link = { ...linkedPieces(gadgets, pointer.which, pointer.id), pointer };
  } else if (activeGadget) {
    link = {
      source: new Set(activeGadget.sourceIds),
      target: new Set(activeGadget.targetIds),
      gadgets: [activeGadget.index],
      pointer: null,
    };
  }

  let readout;
  if (link?.pointer) {
    const { which, id } = link.pointer;
    const problem = which === "source" ? source.problem : target.problem;
    const name = names[which](id);
    // "a and b (not joined)" takes the problem inside its own brackets, not a second pair.
    const pointed = name.endsWith(")")
      ? `${name.slice(0, -1)}, ${problem})`
      : `${name} (${problem})`;
    const other = which === "source" ? "target" : "source";
    if (link.gadgets.length > 0 && unlinkedTree(other)) {
      // Start and end with a search tree last (or a reduction drawn onto one): the links go on
      // to pieces the tree does not draw.
      readout = `${pointed}: ${TREE_LINKS_UNAVAILABLE.charAt(0).toLowerCase()}${TREE_LINKS_UNAVAILABLE.slice(1)}`;
    } else if (link.gadgets.length === 0) {
      readout = `${pointed}: no gadget names this piece.`;
    } else {
      // Each kind's word from the backend's list; none while it hasn't loaded, and then the
      // readout says "a gadget" alone rather than guessing a name (#1104).
      const kinds = [...new Set(link.gadgets.map((gadgetIndex) => gadgets[gadgetIndex].kind))]
        .map(kindWord)
        .filter(Boolean)
        .join(", ");
      const from = link.source.size ? listNames(link.source, names.source) : "the whole instance";
      const to = link.target.size ? listNames(link.target, names.target) : "the whole target";
      const count = link.gadgets.length;
      let by;
      if (count === 1)
        by = kinds ? `${/^[aeiou]/.test(kinds) ? "an" : "a"} ${kinds} gadget` : "a gadget";
      else by = kinds ? `${count} gadgets (${kinds})` : `${count} gadgets`;
      // One gadget with a reason of its own (an edge rule's, a bound's) says the reason instead of
      // listing the pointed side again: the reason already names those pieces (#239).
      const note = count === 1 ? gadgets[link.gadgets[0]].note.trim() : "";
      if (note) {
        const other = which === "source" ? link.target : link.source;
        const otherProblem = which === "source" ? target.problem : source.problem;
        const otherNames = which === "source" ? names.target : names.source;
        const to = other.size ? ` to ${otherProblem} ${listNames(other, otherNames)}` : "";
        readout = `${pointed}, linked by ${by}${to}: ${/[.!?]$/.test(note) ? note : `${note}.`}`;
      } else {
        readout = `${pointed}, linked by ${by}: ${source.problem} ${from} ${ARROW} ${target.problem} ${to}.`;
      }
    }
  } else if (link) {
    const from = link.source.size ? listNames(link.source, names.source) : "the whole instance";
    const to = link.target.size ? listNames(link.target, names.target) : "the whole target";
    readout = `Gadget: ${source.problem} ${from} ${ARROW} ${target.problem} ${to}.`;
  } else {
    readout =
      gadgets.length > 0 && unlinkedTree("target")
        ? TREE_LINKS_UNAVAILABLE
        : gadgets.length > 0
          ? "Point at a piece on either side, or tap it, to see what it became or came from."
          : "This reduction lists no gadgets, so its pieces are not linked across.";
  }

  return (
    <Box
      id={idPrefix}
      data-phase={frame.phase}
      data-frame-index={index}
      data-linked={link ? "true" : "false"}
      data-loading={loading ? "true" : "false"}
      data-source-visualization={source.visualization ?? ""}
      data-target-visualization={target.visualization ?? ""}
      data-build-reveal={target.buildReveal}
      sx={{ display: "flex", flexDirection: "column", gap: 1.5, minWidth: 0 }}
    >
      <PaneGrid
        id={`${idPrefix}-panes`}
        only={only}
        source={
          <ReductionPane
            idPrefix={`${idPrefix}-source`}
            which="source"
            parts={namedParts(labels.source, source.problem)}
            typeControl={typeControls.source ?? null}
            full={full.source ?? null}
            paneHidden={only === "target"}
            loading={loading}
            type={source.type}
            payload={source.payload}
            name={source.problem}
            frame={sourceFrames[index]}
            frames={sourceFrames}
            frameIndex={index}
            note={loading ? null : linkNote("source")}
            hidden={noneHidden}
            hot={link ? link.source : null}
            gadgetColors={colors?.source}
            onPoint={point}
          />
        }
        target={
          <ReductionPane
            idPrefix={`${idPrefix}-target`}
            which="target"
            parts={namedParts(labels.target, target.problem)}
            typeControl={typeControls.target ?? null}
            full={full.target ?? null}
            paneHidden={only === "source"}
            loading={loading}
            note={joinNotes(targetNote, linkNote("target"))}
            type={target.type}
            payload={target.payload}
            name={target.problem}
            frame={targetFrames[index]}
            frames={targetFrames}
            frameIndex={index}
            hidden={hiddenTarget}
            hot={link ? link.target : null}
            gadgetColors={colors?.target}
            onPoint={point}
          />
        }
      />
      {!loading && (
        <AtBottom slots={secondarySlots} slot={secondarySlots.gadgets}>
          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 12px" }}>
            {gadgets.length > 0 && onColorMode && (
              <Box
                id={`${idPrefix}-marks-row`}
                data-gadget-marks={colorMode}
                sx={{ display: "flex", alignItems: "center", gap: 1, flex: "none" }}
              >
                <Box
                  component="span"
                  id={`${idPrefix}-marks-label`}
                  sx={{ fontSize: "0.8125rem", color: "text.secondary" }}
                >
                  Gadgets
                </Box>
                <PictureToggle
                  id={`${idPrefix}-marks`}
                  label="Gadget marks: Plain marks one gadget while you point at it, Color gives every gadget its own color"
                  options={MARK_MODES}
                  value={colorMode}
                  onChange={onColorMode}
                />
              </Box>
            )}
            <Box
              id={`${idPrefix}-link`}
              aria-live="polite"
              data-linked={link ? "true" : "false"}
              sx={{
                flex: "1 1 280px",
                minWidth: 0,
                fontSize: "0.8125rem",
                color: link ? "text.primary" : "text.secondary",
                borderLeft: "3px solid",
                borderColor: link ? GADGET_RING : "transparent",
                pl: 1,
              }}
            >
              {readout}
            </Box>
          </Box>
        </AtBottom>
      )}
      {!loading && (
        <InSlot slot={stepTextSlot}>
          <ReductionCaption
            id={`${idPrefix}-caption`}
            frames={view.frames}
            frameIndex={index}
            gadgets={gadgets}
            describe={describe}
            colors={colors?.byGadget ?? null}
            kindWord={kindWord}
          />
        </InSlot>
      )}
    </Box>
  );
}
