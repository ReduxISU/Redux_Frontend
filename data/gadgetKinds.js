// data/gadgetKinds.js
//
// #229 stage 4, #1104: the Result panel's Gadgets section's own wording. A reduction's `gadgets`
// come from the backend (ProblemProvider/reduce), each with a `gadgetKind` from Redux's shared
// GadgetKind list, serialized as a camelCase string. What each kind is called, its one-line
// explanation and the order the groups are listed in are not here: they come from the backend's
// GET /Navigation/GadgetKinds (ReduxISU/Redux#1104, hooks/useGadgetKinds.js), so this site keeps
// no copy to drift. This file holds only what the page says around them: the group for a kind
// the backend's list does not have, the heading used before the list arrives, the row limit and
// the section's intro.

/** The group for a gadget kind the backend's list does not have (a newer backend's, say). */
export const OTHER_GADGET_KIND = {
  kind: "other",
  label: "Other",
  about: "Gadgets of a kind this page does not describe yet.",
};

/**
 * The one group every gadget goes in while the kinds have not loaded, or could not be loaded.
 * No explanation: without the backend's list the page does not know what the kinds mean.
 */
export const ALL_GADGETS_GROUP = { kind: "all", label: "All gadgets", about: "" };

/** How many rows a group shows before its "Show all n" button. */
export const GADGET_ROW_LIMIT = 10;

/** The line under the Gadgets heading. */
export const GADGETS_INTRO =
  "A gadget is the part of the target the reduction builds for a part of the source. Each row reads source → target.";

/**
 * What a row shows for a side with no ids (a bound is built from the whole instance, not
 * from one piece of it).
 */
export const GADGET_EMPTY_SIDE = { source: "the source instance", target: "the target instance" };
