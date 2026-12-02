// tests/unit/gadgetKinds.test.mjs
//
// #1104: the Gadgets section's groups and the Reduction View's kind words come from the
// backend's gadget kinds (GET /Navigation/GadgetKinds; gadgetKinds.fixture.json is a saved copy
// of its answer). Before they load, or if they can't be, nothing is guessed.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { ALL_GADGETS_GROUP, OTHER_GADGET_KIND } from "../../data/gadgetKinds.js";
import { gadgetKindWord, groupGadgets, normalizeGadgetKinds } from "../../lib/gadgets.js";

const RAW = JSON.parse(
  readFileSync(new URL("./gadgetKinds.fixture.json", import.meta.url), "utf8"),
);
const KINDS = normalizeGadgetKinds(RAW);

const gadget = (index, kind) => ({
  index,
  kind,
  sourceIds: [],
  targetIds: [],
  legacySourceIds: [],
  legacyTargetIds: [],
  note: "",
});

describe("normalizeGadgetKinds (#1104)", () => {
  test("keeps the backend's order, label and description", () => {
    assert.deepEqual(
      KINDS,
      RAW.map((entry) => ({ kind: entry.name, label: entry.label, about: entry.description })),
    );
  });

  test("anything but a list of kinds is not loaded, not an empty list", () => {
    assert.equal(normalizeGadgetKinds(null), null);
    assert.equal(normalizeGadgetKinds({ error: "Not found" }), null);
    assert.equal(normalizeGadgetKinds([]), null);
    assert.equal(normalizeGadgetKinds([{ name: "x" }]), null);
  });
});

describe("groupGadgets (#1104)", () => {
  test("groups in the backend's order, leaving out empty groups", () => {
    const [first, second, third] = KINDS;
    const gadgets = [gadget(0, third.kind), gadget(1, first.kind), gadget(2, third.kind)];
    const groups = groupGadgets(gadgets, KINDS);
    assert.deepEqual(
      groups.map((group) => [group.kind, group.label, group.rows.map((row) => row.index)]),
      [
        [first.kind, first.label, [1]],
        [third.kind, third.label, [0, 2]],
      ],
    );
    assert.ok(!groups.some((group) => group.kind === second.kind));
  });

  test("a kind the backend does not list goes under Other, last", () => {
    const groups = groupGadgets([gadget(0, "brandNew"), gadget(1, KINDS[0].kind)], KINDS);
    assert.deepEqual(
      groups.map((group) => group.kind),
      [KINDS[0].kind, OTHER_GADGET_KIND.kind],
    );
    assert.equal(groups.at(-1).label, OTHER_GADGET_KIND.label);
  });

  test("without the kinds, every gadget is in one neutral group with no explanation", () => {
    const gadgets = [gadget(0, KINDS[2].kind), gadget(1, KINDS[0].kind)];
    const groups = groupGadgets(gadgets, null);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].label, ALL_GADGETS_GROUP.label);
    assert.equal(groups[0].about, "");
    assert.deepEqual(
      groups[0].rows.map((row) => row.index),
      [0, 1],
    );
    assert.deepEqual(groupGadgets([], null), []);
  });
});

describe("gadgetKindWord (#1104)", () => {
  test("is the lowercase singular of the backend's label", () => {
    for (const { kind, label } of KINDS) {
      assert.equal(gadgetKindWord(kind, KINDS), label.replace(/s$/, "").toLowerCase());
    }
  });

  test("an unlisted kind reads as Other's word, and nothing is guessed before loading", () => {
    assert.equal(gadgetKindWord("brandNew", KINDS), OTHER_GADGET_KIND.label.toLowerCase());
    assert.equal(gadgetKindWord(KINDS[0].kind, null), null);
  });
});
