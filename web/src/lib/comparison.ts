export const comparisonCriteria = [
  { key: "accuracy", label: "Accuracy", description: "Which response is more factually correct?" },
  { key: "completeness", label: "Completeness", description: "Which response covers the request better?" },
  { key: "clarity", label: "Clarity", description: "Which response is easier to understand?" },
] as const;

export type ComparisonCriteria = Record<(typeof comparisonCriteria)[number]["key"], "A" | "B" | "tie">;

export function validComparisonCriteria(value: unknown): value is ComparisonCriteria {
  if (!value || typeof value !== "object") return false;
  const criteria = value as Record<string, unknown>;
  return comparisonCriteria.every(({ key }) => ["A", "B", "tie"].includes(String(criteria[key])));
}
