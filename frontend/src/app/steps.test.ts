import { describe, expect, it } from "vitest";

import { blockedStepReason, STEPS } from "./steps";

describe("steps", () => {
  it("follow the order of the usual workflow", () => {
    expect(STEPS).toEqual(["model", "study", "solve", "result", "export"]);
  });

  it("only open the model step while there is no project content", () => {
    expect(STEPS.filter((step) => blockedStepReason(step, false, "checking") === null)).toEqual(["model"]);
    expect(blockedStepReason("study", false, "checking")).toBe("study");
    expect(blockedStepReason("solve", false, "checking")).toBe("solve");
  });

  it("open the study as soon as there is a part", () => {
    expect(STEPS.filter((step) => blockedStepReason(step, true, "blocked") === null)).toEqual(["model", "study"]);
  });

  it("say what keeps the study from being solved", () => {
    expect(blockedStepReason("solve", true, "checking")).toBe("checking");
    expect(blockedStepReason("solve", true, "unchecked")).toBe("unchecked");
    expect(blockedStepReason("solve", true, "blocked")).toBe("blocked");
    expect(blockedStepReason("solve", true, "ready")).toBe("coming");
    expect(blockedStepReason("result", true, "ready")).toBe("result");
  });
});
