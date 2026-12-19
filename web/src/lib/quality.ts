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

const commonWords = new Set([
  "the", "and", "that", "this", "with", "from", "for", "are", "was", "has", "have", "better",
  "answer", "response", "correct", "more", "than", "because", "very", "good", "bad", "it", "is",
]);

function words(value: unknown): Set<string> {
  if (typeof value !== "string") return new Set();
  return new Set((value.toLocaleLowerCase("en-US").match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((word) => word.length >= 3 && !commonWords.has(word)));
}

/** Conservative text check. Unclear explanations go to a reviewer. */
export function explanationMatchesTask(taskType: string, answer: Answer, payload: Answer): boolean {
  const explanation = words(taskType === "compare" ? answer.rationale : answer.comment);
  const source = taskType === "compare"
    ? [payload.prompt, answer.choice === "A" ? payload.responseA : payload.responseB]
    : [payload.source, payload.translation];
  const context = new Set(source.flatMap((value) => [...words(value)]));
  return explanation.size >= 5 && [...explanation].some((word) => context.has(word));
}

/** Route unclear explanations to manual review. */
export function autoReview(reviewMode: string, taskType: string, answer: Answer, gold: Answer | null, timeSpentS: number, payload: Answer): Verdict {
  if (reviewMode !== "auto") return { status: "pending_review", note: null };
  if (timeSpentS < 3) return { status: "rejected", note: "Submitted too quickly" };
  if (gold) {
    const ok =
      (taskType === "compare" && answer.choice === gold.choice) ||
      (taskType === "classify" && answer.label === gold.label) ||
      (taskType === "rate" && Number(answer.score) === Number(gold.score));
    if (!ok) return { status: "rejected", note: "Failed a quality-check question" };
  }
  if ((taskType === "compare" || taskType === "rate") && !explanationMatchesTask(taskType, answer, payload)) {
    return { status: "pending_review", note: "Explanation needs a reviewer to check task relevance" };
  }
  return { status: "approved", note: gold ? "Passed a quality check" : "Auto-approved" };
}
