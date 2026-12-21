// describeComputeFailure: a rejected run shows Redux's detail and, when Redux gives one, its hint (Redux#1121).
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { describeComputeFailure } from "../../hooks/useComputeRequest.js";
import { ReduxRequestError } from "../../lib/redux/index.js";

const rejected = (payload) => new ReduxRequestError("rejected", { status: 400, payload });

describe("describeComputeFailure", () => {
  test("a 400 with a hint shows the detail, then the hint", () => {
    const failure = describeComputeFailure(
      rejected({
        error: "number_too_large",
        detail: "A number grew too large.",
        hint: "Try an instance with smaller numbers.",
      }),
    );
    assert.equal(failure.headline, "Redux rejected this instance");
    assert.equal(failure.detail, "A number grew too large. Try an instance with smaller numbers.");
  });

  test("a 400 without a hint shows the detail alone", () => {
    const failure = describeComputeFailure(
      rejected({ error: "something", detail: "Not allowed." }),
    );
    assert.equal(failure.detail, "Not allowed.");
  });

  test("a blank hint adds nothing", () => {
    const failure = describeComputeFailure(
      rejected({ error: "something", detail: "Not allowed.", hint: "  " }),
    );
    assert.equal(failure.detail, "Not allowed.");
  });
});
