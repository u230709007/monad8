import "server-only";

export type Verdict = { status: "approved" | "rejected" | "pending_review"; note: string | null };

type Answer = Record<string, unknown>;

/** Validate the answer shape. Throws a user-facing message on bad input. */
export function validateAnswer(taskType: string, payload: Answer, answer: Answer): void {
  if (taskType === "compare") {
    if (answer.choice !== "A" && answer.choice !== "B") throw new Error("Pick a response");
    if (typeof answer.rationale !== "string" || answer.rationale.trim().length < 40)
      throw new Error("The rationale must be at least 40 characters");
  } else if (taskType === "classify") {
    const options = payload.options as string[];
    if (typeof answer.label !== "string" || !options.includes(answer.label)) throw new Error("Pick a label");
  } else if (taskType === "rate") {
    const s = Number(answer.score);
    if (!Number.isInteger(s) || s < 1 || s > 5) throw new Error("Pick a score from 1 to 5");
    if (typeof answer.comment !== "string" || answer.comment.trim().length < 30)
      throw new Error("The comment must be at least 30 characters");
  } else {
    throw new Error("Unknown task type");
  }
}

/**
 * Automatic quality review. Hidden gold questions catch random clicking; everything else in
 * an auto-review project is approved at once so the worker is paid within seconds.
 * Manual-review projects wait for a reviewer.
 */
export function autoReview(reviewMode: string, taskType: string, answer: Answer, gold: Answer | null, timeSpentS: number): Verdict {
  if (reviewMode !== "auto") return { status: "pending_review", note: null };
  if (timeSpentS < 3) return { status: "rejected", note: "Submitted too quickly" };
  if (gold) {
    const ok =
      (taskType === "compare" && answer.choice === gold.choice) ||
      (taskType === "classify" && answer.label === gold.label);
    if (!ok) return { status: "rejected", note: "Failed a quality-check question" };
  }
  return { status: "approved", note: gold ? "Passed a quality check" : "Auto-approved" };
}
