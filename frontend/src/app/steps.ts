export const STEPS = ["model", "study", "solve", "result", "export"] as const;

export type Step = (typeof STEPS)[number];
/** Why a step cannot open: what it needs first, or `check` when the check of the study says why. */
export type BlockedReason = Exclude<Step, "model"> | "check";

/** Each step needs the content of the previous one. Null when the step is open. */
export function blockedStepReason(step: Step, hasPart: boolean, isStudyReady: boolean): BlockedReason | null {
  if (step === "model" || (step === "study" && hasPart)) return null;
  if (step !== "solve" || !hasPart) return step;
  return isStudyReady ? null : "check";
}
