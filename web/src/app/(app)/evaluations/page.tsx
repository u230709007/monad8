"use client";
import Link from "next/link";
import { useData } from "@/lib/client";
import type { Consensus } from "@/lib/consensus";
import { comparisonCriteria, type ComparisonCriteria } from "@/lib/comparison";
import type { QualityAssessment } from "@/lib/quality";
import { Badge, Card, ErrorNote, Spinner } from "@/components/ui";
import { QualityBreakdown } from "@/components/QualityBreakdown";

type Evaluation = {
  id: number; taskId: number; project: string; status: string; createdAt: string;
  prompt: string; choice: "A" | "B"; rationale: string; criteria: ComparisonCriteria | null;
  quality: QualityAssessment | null; consensus: Consensus;
};

export default function EvaluationsPage() {
  const { data, error } = useData<{ evaluations: Evaluation[] }>("/api/evaluations");
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!data) return <Spinner />;
  return (
    <main className="mx-auto max-w-4xl space-y-5 px-5 py-8">
      <div>
        <h1 className="text-2xl font-semibold">My evaluations</h1>
        <p className="mt-1 text-sm text-muted">Your model comparisons and agreement with other contributors.</p>
      </div>
      {data.evaluations.length === 0 && (
        <Card className="p-6">
          <p className="text-sm text-muted">No comparisons submitted yet.</p>
          <Link href="/projects" className="mt-3 inline-block text-brand">Browse projects</Link>
        </Card>
      )}
      {data.evaluations.map((item) => (
        <Card key={item.id} className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted">{item.project} · Task #{item.taskId}</p>
            <Badge tone={item.status === "approved" ? "green" : item.status === "rejected" ? "red" : "amber"}>{item.status}</Badge>
          </div>
          <h2 className="mt-3 font-semibold">{item.prompt}</h2>
          <p className="mt-2 text-sm">Your choice · Response {item.choice}</p>
          {item.criteria && (
            <div className="mt-2 flex flex-wrap gap-2">
              {comparisonCriteria.map(({ key, label }) => (
                <span key={key} className="rounded-lg bg-canvas px-2 py-1 text-xs">{label} · {item.criteria![key]}</span>
              ))}
            </div>
          )}
          <p className="mt-3 text-sm text-muted">{item.rationale}</p>
          <QualityBreakdown quality={item.quality} />
          <div className="mt-4 rounded-xl bg-canvas p-3 text-sm">
            <p className="font-medium">Contributor consensus</p>
            {item.consensus.state === "waiting" ? (
              <p className="mt-1 text-muted">Waiting for 3 approved comparisons · {item.consensus.votes}/3</p>
            ) : (
              <>
                <p className="mt-1">{item.consensus.state === "tie" ? "Tie" : `Response ${item.consensus.state} leads`} · {item.consensus.agreement}% agreement</p>
                <p className="mt-1 text-xs text-muted">A: {item.consensus.counts?.A} · B: {item.consensus.counts?.B} · Approved votes only</p>
              </>
            )}
          </div>
        </Card>
      ))}
    </main>
  );
}
