export const STEPS = ["model", "study", "solve", "result", "export"] as const;

export type Step = (typeof STEPS)[number];
export type BlockedStep = Exclude<Step, "model">;

/** The step whose content is missing before this one can open, or null if it is open. */
export function blockedStepReason(step: Step): BlockedStep | null {
  // Each step needs the content of the previous one, and nothing can be imported yet.
  return step === "model" ? null : step;
}
