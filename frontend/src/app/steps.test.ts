import { describe, expect, it } from "vitest";

import { blockedStepReason, STEPS } from "./steps";

describe("steps", () => {
  it("follow the order of the usual workflow", () => {
    expect(STEPS).toEqual(["model", "study", "solve", "result", "export"]);
  });

  it("only open the model step while there is no project content", () => {
    expect(STEPS.filter((step) => blockedStepReason(step, false, false) === null)).toEqual(["model"]);
    expect(blockedStepReason("study", false, false)).toBe("study");
    expect(blockedStepReason("solve", false, false)).toBe("solve");
  });

  it("open the study as soon as there is a part", () => {
    expect(STEPS.filter((step) => blockedStepReason(step, true, false) === null)).toEqual(["model", "study"]);
  });

  it("open the computation once the study is ready", () => {
    expect(blockedStepReason("solve", true, false)).toBe("check");
    expect(blockedStepReason("solve", true, true)).toBeNull();
    expect(blockedStepReason("result", true, true)).toBe("result");
  });
});
