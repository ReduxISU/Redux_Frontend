// tests/unit/browserTestHalves.test.mjs
//
// CI runs the browser tests in two halves (playwright.config.js, .github/workflows/rbs.yml). If the
// second half's job went missing, half of the tests would stop running and nothing would fail, so
// this checks that the job is there, that it asks for the second half, and that publishing waits
// for it.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const workflow = readFileSync(new URL("../../.github/workflows/rbs.yml", import.meta.url), "utf8");
const config = readFileSync(new URL("../../playwright.config.js", import.meta.url), "utf8");

/** A job's lines: from its name to the next line indented as little. */
function job(name) {
  const lines = workflow.split(/\r?\n/);
  const start = lines.indexOf(`  ${name}:`);
  assert.notEqual(start, -1, `rbs.yml has no ${name} job`);
  const length = lines.slice(start + 1).findIndex((line) => /^ {0,2}\S/.test(line));
  return lines.slice(start, length === -1 ? undefined : start + 1 + length).join("\n");
}

describe("the two halves of the browser tests", () => {
  it("are two, as many as there are jobs", () => {
    assert.match(config, /shard: half \? \{ current: half, total: 2 \} : undefined/);
  });

  it("the second runs in a job of its own, which can fail", () => {
    const second = job("browser-tests-2");
    assert.match(second, /BROWSER_TEST_HALF=2/);
    assert.match(second, /rbs build && rbs integration-test/);
    assert.match(second, /exit \$result/);
    assert.doesNotMatch(second, /continue-on-error|^ {4}if:/m);
  });

  it("nothing is published before both have passed", () => {
    assert.match(job("publish-preview"), /needs: \[build-test, browser-tests-2\]/);
  });
});
