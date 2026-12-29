import { describe, expect, it } from "vitest";

import { blockedStepReason, STEPS } from "./steps";

describe("steps", () => {
  it("follow the order of the usual workflow", () => {
    expect(STEPS).toEqual(["model", "study", "solve", "result", "export"]);
  });

  it("only open the model step while there is no project content", () => {
    expect(STEPS.filter((step) => blockedStepReason(step) === null)).toEqual(["model"]);
  });
});
