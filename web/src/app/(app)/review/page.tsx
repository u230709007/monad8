"use client";
import { useState } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import { api, refreshAll, useData } from "@/lib/client";
import { formatDuration, formatMon } from "@/lib/money";
import { Badge, Button, Card, ErrorNote, Spinner, timeAgo } from "@/components/ui";
import { QualityBreakdown } from "@/components/QualityBreakdown";
import type { QualityAssessment } from "@/lib/quality";

type Item = {
  quality: QualityAssessment | null;
  id: number;
  worker: string;
  project: string;
  taskType: string;
  amount: number;
  billed: number;
  hourlyRate: number;
  createdAt: string;
  timeSpent: number;
  payload: Record<string, string>;
  answer: Record<string, string | number>;
};
type ReviewData = {
  queue: Item[];
  failed: { id: number; amount: number; error: string; createdAt: string; worker: string }[];
  vault: { available: number; liabilities: number; paused: boolean } | null;
};

export default function ReviewPage() {
  const { data, error, reload } = useData<ReviewData>("/api/review");
  const [retrying, setRetrying] = useState(false);
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!data) return <Spinner />;

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Review</h1>
        <p className="mt-1 text-sm text-muted">Approving a submission pays the contributor on-chain at the same moment.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-1">
        <Card className="p-4">
          <p className="text-xs text-muted">Vault status</p>
          <p className="mt-1">
            {data.vault ? (
              data.vault.paused ? <Badge tone="red">Paused</Badge> : <Badge tone="green">Active</Badge>
            ) : (
              <Badge tone="amber">Not connected</Badge>
            )}
          </p>
        </Card>
      </div>

      {data.failed.length > 0 && (
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">{data.failed.length} failed payouts</p>
            <Button
              variant="secondary"
              loading={retrying}
              onClick={async () => {
                setRetrying(true);
                await api("/api/review/retry", { method: "POST" }).catch(() => undefined);
                setRetrying(false);
                reload();
              }}
            >
              <RotateCcw className="size-4" /> Retry all
            </Button>
          </div>
          <ul className="mt-3 space-y-1 text-xs text-muted">
            {data.failed.slice(0, 5).map((f) => (
              <li key={f.id}>
                {f.worker} · {formatMon(f.amount)} MON · {f.error}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="space-y-4">
        <h2 className="font-semibold">Pending submissions ({data.queue.length})</h2>
        {data.queue.length === 0 && (
          <Card className="p-10 text-center text-sm text-muted">The review queue is empty.</Card>
        )}
        {data.queue.map((item) => (
          <ReviewItem key={item.id} item={item} onDone={reload} />
        ))}
      </div>
    </div>
  );
}

function ReviewItem({ item, onDone }: { item: Item; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: "approve" | "reject") {
    setLoading(decision);
    setError(null);
    try {
      await api("/api/review", { body: { submissionId: item.id, decision, note } });
      onDone();
      refreshAll();
    } catch (e) {
      setError((e as Error).message);
      setLoading(null);
    }
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm">
          <span className="font-medium">{item.worker}</span>
          <span className="text-muted">·</span>
          <span className="text-muted">{item.project}</span>
          <span className="text-muted">·</span>
          <span className="text-muted">{timeAgo(item.createdAt)}</span>
        </div>
        <span className="text-sm font-semibold text-money">
          {formatMon(item.amount)} MON{" "}
          <span className="text-xs font-normal text-muted">at {formatMon(item.hourlyRate)} MON/hr</span>
        </span>
      </div>

      <div className="mt-4 grid gap-3 text-sm md:grid-cols-2">
        {Object.entries(item.payload).map(([k, v]) => (
          <div key={k} className="rounded-xl bg-canvas p-3">
            <p className="text-xs uppercase tracking-wide text-muted">{k}</p>
            <p className="mt-1">{Array.isArray(v) ? v.join(", ") : v}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 rounded-xl border border-brand/20 bg-brand-soft/40 p-3 text-sm">
        <p className="text-xs uppercase tracking-wide text-brand">Contributor answer · {formatDuration(item.timeSpent)} spent, {formatDuration(item.billed)} billable</p>
        {Object.entries(item.answer).map(([k, v]) => (
          <p key={k} className="mt-1">
            <span className="text-muted">{k}: </span>
            {v}
          </p>
        ))}
      </div>

      <QualityBreakdown quality={item.quality} />
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note (required to reject)"
          className="h-10 flex-1 rounded-xl border border-line px-3 text-sm outline-none focus:border-brand"
        />
        <Button variant="danger" loading={loading === "reject"} onClick={() => decide("reject")}>
          <X className="size-4" /> Reject
        </Button>
        <Button variant="success" loading={loading === "approve"} onClick={() => decide("approve")}>
          <Check className="size-4" /> Approve & pay
        </Button>
      </div>
      <div className="mt-2">
        <ErrorNote>{error}</ErrorNote>
      </div>
    </Card>
  );
}
