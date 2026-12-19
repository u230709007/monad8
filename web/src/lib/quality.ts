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

export type QualityAssessment = {
  score: number;
  criteria: { label: string; points: number; max: number; reason: string }[];
  example: { strong: string; weak: string } | null;
};

/** Explainable text heuristics. These do not measure factual accuracy. */
export function assessQuality(taskType: string, answer: Answer, payload: Answer): QualityAssessment | null {
  if (taskType !== "compare" && taskType !== "rate") return null;
  const text = taskType === "compare" ? answer.rationale : answer.comment;
  const tokens = words(text);
  const source = taskType === "compare"
    ? [payload.prompt, answer.choice === "A" ? payload.responseA : payload.responseB]
    : [payload.source, payload.translation];
  const context = new Set(source.flatMap((value) => [...words(value)]));
  const matches = [...tokens].filter((word) => context.has(word));
  const criteria = [
    { label: "Detail", points: typeof text === "string" && text.trim().length >= 40 ? 25 : 0, max: 25,
      reason: "At least 40 characters earns 25 points." },
    { label: "Specificity", points: Math.min(25, tokens.size * 5), max: 25,
      reason: `${tokens.size} distinct content words; 5 points each, up to 25.` },
    { label: "Task relevance", points: Math.min(30, matches.length * 10), max: 30,
      reason: matches.length ? `Shared task words: ${matches.slice(0, 3).join(", ")}.` : "No shared content words found." },
    { label: "Decision", points: (taskType === "compare" ? answer.choice === "A" || answer.choice === "B" :
      Number.isInteger(Number(answer.score)) && Number(answer.score) >= 1 && Number(answer.score) <= 5) ? 20 : 0,
      max: 20, reason: "A valid choice or rating earns 20 points." },
  ];
  return {
    score: criteria.reduce((total, criterion) => total + criterion.points, 0),
    criteria,
    example: qualityExample(taskType, payload),
  };
}

function qualityExample(taskType: string, payload: Answer): QualityAssessment["example"] {
  if (taskType === "compare" && payload.prompt === "What is the boiling point of water at sea level?") {
    return {
      strong: "Response A gives 100 °C at sea level and explains that lower pressure changes the boiling point. Response B incorrectly claims 90 °C everywhere.",
      weak: "Response A is better because it is the best answer and makes more sense.",
    };
  }
  if (taskType === "rate" && payload.source === "It's raining cats and dogs.") {
    return {
      strong: "The translation renders the idiom literally as cats and dogs. It should say that it is raining heavily, so the meaning is lost.",
      weak: "The translation is bad and does not sound very good to me.",
    };
  }
  const comparisons: Record<string, { strong: string; weak: string }> = {
    "Show two ways to reverse a list in Python.": {
      strong: "Response A distinguishes in-place reverse() from slicing, which creates a new list. Response B gives one method and incorrectly rules out others.",
      weak: "A is better because it is more helpful and gives a better answer.",
    },
    "Write a polite one-line follow-up for an email.": {
      strong: "Response B uses a courteous follow-up and gives the recipient time to reply. Response A uses an impatient command.",
      weak: "B sounds good and is the best response here.",
    },
    "Explain photosynthesis in one sentence.": {
      strong: "Response A names light, carbon dioxide and water as inputs and glucose and oxygen as outputs. Response B describes the process incorrectly.",
      weak: "A is more correct and makes more sense than B.",
    },
    "What are the options for traveling from Istanbul to Ankara?": {
      strong: "Response A lists train, bus, plane and car. Response B incorrectly limits the options to flying.",
      weak: "A is the better answer because it has more information.",
    },
    "Suggest a daily exercise routine for a beginner.": {
      strong: "Response A starts with a manageable walk and gradual strength training. Response B doubles exercise time daily, which is unsuitable for a beginner.",
      weak: "A is good and seems better for this question.",
    },
  };
  if (taskType === "compare" && typeof payload.prompt === "string") return comparisons[payload.prompt] ?? null;
  const ratings: Record<string, { strong: string; weak: string }> = {
    "Please make sure to back up your files before updating.": {
      strong: "The Turkish sentence preserves both the backup instruction and the timing before the update. A high rating fits the meaning.",
      weak: "The translation is good and sounds fine to me.",
    },
    "The meeting has been pushed back to next Thursday.": {
      strong: "The translation says last Thursday instead of next Thursday. This changes the meeting date, so the rating should be low.",
      weak: "The translation has some problems and could be better.",
    },
    "Your order is on its way and should arrive within 3 business days.": {
      strong: "The translation preserves the shipment status and the three-business-day estimate. The meaning is clear and accurate.",
      weak: "It looks correct and is a pretty good translation.",
    },
  };
  if (taskType === "rate" && typeof payload.source === "string") return ratings[payload.source] ?? null;
  return null;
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
  const assessment = assessQuality(taskType, answer, payload);
  if (assessment && (assessment.score < 65 || !explanationMatchesTask(taskType, answer, payload))) {
    return { status: "pending_review", note: "Explanation needs a reviewer to check task relevance" };
  }
  return { status: "approved", note: gold ? "Passed a quality check" : "Auto-approved" };
}

