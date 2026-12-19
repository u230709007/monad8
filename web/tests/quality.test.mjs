import test from "node:test";
import assert from "node:assert/strict";
import { assessQuality, autoReview, validateAnswer } from "../src/lib/quality.ts";
import { payFor, parseMon } from "../src/lib/money.ts";

const payload = {
  prompt: "What is the boiling point of water at sea level?",
  responseA: "Water boils at 100 degrees Celsius at sea level.",
  responseB: "Water always boils at 90 degrees.",
};

test("specific comparison can be approved", () => {
  const answer = { choice: "A", rationale: "It gives 100 degrees Celsius and specifies sea level." };
  validateAnswer("compare", payload, answer);
  assert.equal(autoReview("auto", "compare", answer, { choice: "A" }, 20, payload).status, "approved");
});

test("generic explanations go to manual review", () => {
  const answer = { choice: "A", rationale: "This one is much better and makes more sense overall." };
  assert.equal(autoReview("auto", "compare", answer, null, 20, payload).status, "pending_review");
});

test("quality score explains each point and supplies examples for the same task", () => {
  const strong = assessQuality("compare", {
    choice: "A",
    rationale: "Water boils at 100 degrees Celsius at sea level; pressure changes the boiling point.",
  }, payload);
  const weak = assessQuality("compare", { choice: "A", rationale: "This answer is much better." }, payload);
  assert.ok(strong.score > weak.score);
  assert.equal(strong.score, strong.criteria.reduce((sum, item) => sum + item.points, 0));
  assert.equal(strong.score <= 100, true);
  assert.ok(strong.example.strong.includes("100 °C"));
  assert.ok(strong.example.weak);
  assert.equal(assessQuality("classify", { label: "Positive" }, {}), null);
});

test("gold mismatch and fast submissions are rejected", () => {
  assert.equal(autoReview("auto", "classify", { label: "Positive" }, { label: "Negative" }, 10, {}).status, "rejected");
  assert.equal(autoReview("auto", "classify", { label: "Positive" }, null, 1, {}).status, "rejected");
});

test("manual projects wait for review", () => {
  assert.equal(autoReview("manual", "classify", { label: "Positive" }, null, 10, {}).status, "pending_review");
});

test("invalid answers are rejected", () => {
  assert.throws(() => validateAnswer("classify", { options: ["Positive"] }, { label: "Other" }));
  assert.throws(() => validateAnswer("rate", {}, { score: 6, comment: "A sufficiently long comment for testing." }));
});

test("hourly pay and MON amounts use micro-MON", () => {
  assert.equal(payFor(25_000_000, 1800), 12_500_000);
  assert.equal(parseMon("12.5"), 12_500_000);
  assert.equal(parseMon("invalid"), null);
});
