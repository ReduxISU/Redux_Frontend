// tests/unit/noTagCopies.test.mjs
//
// #354: this site keeps no copy of the backend's tag values. Every filter value, label and
// description comes from GET /Navigation/TagVocabulary (data/taxonomy.js,
// hooks/useTagVocabulary.js). This test fails if app code gains a hard-coded list of them
// again: an option list, a label table or a rename map.
//
// How it looks: for each source file, comments are dropped and every backend name (as a word,
// "BruteForce", or a quoted string) and every label (as a quoted string, "Brute Force") from
// the saved vocabulary (tagVocabulary.fixture.json) is looked for. Three or more different
// values of one tag category in one file is a list. One or two is fine: code may name a value
// it has to treat specially (Complexity Class's NP filter, a randomized "Stochastic" solver).
//
// The one allowed exception: the picture-type maps that still live in the frontend until
// picture types come from the backend (ReduxISU/Redux#841). They match the vocabulary's
// `visualizationType` list, so that category is allowed in exactly the files below. Delete an
// entry when #841 lands; never add one for another category.
//
// #1104: the same goes for gadget kinds. What each kind is called, its explanation and their
// order come from GET /Navigation/GadgetKinds (hooks/useGadgetKinds.js); gadgetKinds.fixture.json
// is a saved copy. A file quoting three or more kinds' labels ("Edge rules") or explanations is a
// copy of that list. Kind names ("edgeRule") are not counted: code has to name the kinds it
// treats differently (lib/gadgets.js says each kind's gadget in its own sentence), and short
// names like "group" and "element" are everyday words in rendering code.

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const SCANNED_DIRS = ["data", "lib", "hooks", "components", "pages"];
const VOCABULARY = JSON.parse(
  readFileSync(new URL("./tagVocabulary.fixture.json", import.meta.url), "utf8"),
);

const GADGET_KINDS = JSON.parse(
  readFileSync(new URL("./gadgetKinds.fixture.json", import.meta.url), "utf8"),
);

// Last copies of backend values, kept until ReduxISU/Redux#841. Paths use forward slashes.
const ALLOWED = {
  visualizationType: new Set([
    "data/taxonomy.js", // PICTURE_TYPE_MAP, LEGACY_VISUALIZATION_TYPE_MAP
    "data/visualizationTypes.js", // VISUALIZATION_TYPE_MAP, the renderer for each legacy type
  ]),
};

// A file with this many different values of one category holds a list of them.
const LIST_SIZE = 3;

function sourceFiles(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files.push(...sourceFiles(path));
    else if (/\.(m?js|jsx)$/.test(name)) files.push(path);
  }
  return files;
}

/** The source without comments, so prose that mentions values is not counted. */
function withoutComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|\s)\/\/.*$/gm, "$1");
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The values of each vocabulary category the code names, as `{ [category]: string[] }`.
 * Exported in spirit for the self-check below; pure.
 */
function valuesNamed(code) {
  const found = {};
  for (const [category, entries] of Object.entries(VOCABULARY)) {
    const hits = [];
    for (const { name, label } of entries) {
      const quoted = (text) => new RegExp(`["'\`]${escapeRegExp(text)}["'\`]`).test(code);
      // A one- or two-letter name ("P", "NP") is only counted quoted, never as a bare word.
      const asWord = name.length > 2 && new RegExp(`\\b${escapeRegExp(name)}\\b`).test(code);
      if (asWord || quoted(name) || quoted(label)) hits.push(name);
    }
    if (hits.length > 0) found[category] = hits;
  }
  return found;
}

const quotedIn = (code, text) => new RegExp(`["'\`]${escapeRegExp(text)}["'\`]`).test(code);

/** The gadget kinds whose label or explanation the code quotes (#1104). */
function gadgetKindsNamed(code) {
  return GADGET_KINDS.filter(
    ({ label, description }) => quotedIn(code, label) || quotedIn(code, description),
  ).map(({ name }) => name);
}

function listsIn(code, path) {
  const lists = Object.entries(valuesNamed(code))
    .filter(([category, hits]) => hits.length >= LIST_SIZE && !ALLOWED[category]?.has(path))
    .map(([category, hits]) => `${path}: ${category} values ${hits.join(", ")}`);
  const kinds = gadgetKindsNamed(code);
  if (kinds.length >= LIST_SIZE) lists.push(`${path}: gadget kinds ${kinds.join(", ")}`);
  return lists;
}

describe("no frontend copy of the backend's tag values (#354)", () => {
  test("no app file holds a list of one tag category's values", () => {
    const problems = [];
    for (const dir of SCANNED_DIRS) {
      for (const file of sourceFiles(join(ROOT, dir))) {
        const path = relative(ROOT, file).replaceAll("\\", "/");
        problems.push(...listsIn(withoutComments(readFileSync(file, "utf8")), path));
      }
    }
    assert.deepEqual(
      problems,
      [],
      "Read these values from the backend's tag vocabulary (data/taxonomy.js) or gadget kinds (hooks/useGadgetKinds.js) instead.",
    );
  });

  test("the check catches the kinds of copies it is for", () => {
    const labelTable = `const OPTIONS = [{ key: "bruteForce", label: "Brute Force" },
      { key: "greedy", label: "Greedy" }, { key: "backtracking", label: "Backtracking" }];`;
    assert.equal(listsIn(labelTable, "data/x.js").length, 1);
    const renameMap = `export const MAP = { Polynomial: "polynomial", Exponential: "exponential",
      Factorial: "factorial" };`;
    assert.equal(listsIn(renameMap, "data/x.js").length, 1);
    const classes = `["NP-Complete", "NP-Hard", "BQP"]`;
    assert.equal(listsIn(classes, "data/x.js").length, 1);
  });

  test("naming one or two values, or mentioning them in comments, is fine", () => {
    assert.deepEqual(listsIn(`if (name === "Stochastic") run();`, "lib/x.js"), []);
    const commented = withoutComments(`// Greedy, Backtracking and Heuristic solvers\nrun();`);
    assert.deepEqual(listsIn(commented, "lib/x.js"), []);
  });

  test("a copy of the gadget kinds is caught, the kinds' names in code are not (#1104)", () => {
    const labelTable = `export const GADGET_KINDS = [{ kind: "bound", label: "Bounds" },
      { kind: "group", label: "Groups" }, { kind: "edgeRule", label: "Edge rules" }];`;
    assert.equal(listsIn(labelTable, "data/x.js").length, 1);
    const explanations = GADGET_KINDS.slice(0, 3)
      .map(({ description }) => JSON.stringify(description))
      .join(", ");
    assert.equal(listsIn(`const ABOUT = [${explanations}];`, "data/x.js").length, 1);
    const perKind = `switch (gadget.kind) { case "element": a(); break; case "group": b(); break;
      case "edgeRule": c(); break; case "bound": d(); break; case "palette": e(); }`;
    assert.deepEqual(listsIn(perKind, "lib/x.js"), []);
    assert.deepEqual(
      listsIn(`const label = kinds.find((k) => k.kind === "bound").label;`, "lib/x.js"),
      [],
    );
  });

  test("the picture-type exception holds only for its own files", () => {
    const legacy = `{ GraphD3: "graph", SetD3: "nestedSet", DynamicTable: "table" }`;
    assert.deepEqual(listsIn(legacy, "data/taxonomy.js"), []);
    assert.equal(listsIn(legacy, "data/other.js").length, 1);
  });
});
