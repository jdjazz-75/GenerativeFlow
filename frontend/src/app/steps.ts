export const STEPS = ["model", "study", "solve", "result", "export"] as const;

export type Step = (typeof STEPS)[number];
/** Why a step cannot open: what it needs first, or that it does not exist yet. */
export type BlockedReason = Exclude<Step, "model"> | "coming";

/** Each step needs the content of the previous one. Null when the step is open. */
export function blockedStepReason(step: Step, hasPart: boolean): BlockedReason | null {
  if (step === "model") return null;
  return step === "study" && hasPart ? "coming" : step;
}
