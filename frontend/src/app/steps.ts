export const STEPS = ["model", "study", "solve", "result", "export"] as const;

export type Step = (typeof STEPS)[number];
/** What the check of the study allows: `blocked` when something in it must be corrected first. */
export type StudyReadiness = "checking" | "unchecked" | "blocked" | "ready";
/** Why a step cannot open: what it needs first, what is wrong in the study, or that it does not exist yet. */
export type BlockedReason = Exclude<Step, "model"> | Exclude<StudyReadiness, "ready"> | "coming";

/** Each step needs the content of the previous one. Null when the step is open. */
export function blockedStepReason(step: Step, hasPart: boolean, study: StudyReadiness): BlockedReason | null {
  if (step === "model" || (step === "study" && hasPart)) return null;
  if (step !== "solve" || !hasPart) return step;
  return study === "ready" ? "coming" : study;
}
