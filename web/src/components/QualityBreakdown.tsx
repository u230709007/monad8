import type { QualityAssessment } from "@/lib/quality";

export function QualityBreakdown({ quality }: { quality: QualityAssessment | null | undefined }) {
  if (!quality) return null;
  return (
    <details className="mt-3 rounded-xl border border-line bg-white p-3 text-sm text-ink">
      <summary className="cursor-pointer font-semibold">Quality indicators · {quality.score}/100</summary>
      <p className="mt-2 text-xs text-muted">Text-based indicators. Factual accuracy still needs review.</p>
      <ul className="mt-2 space-y-2">
        {quality.criteria.map((criterion) => (
          <li key={criterion.label}>
            <span className="font-medium">{criterion.label} · {criterion.points}/{criterion.max}</span>
            <p className="text-xs text-muted">{criterion.reason}</p>
          </li>
        ))}
      </ul>
      {quality.example && (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <p><span className="font-medium text-money">Specific example</span> · {quality.example.strong}</p>
          <p><span className="font-medium text-muted">Weak example</span> · {quality.example.weak}</p>
        </div>
      )}
    </details>
  );
}
