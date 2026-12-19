"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { BookOpen, CheckCircle2, ChevronLeft, Clock, Hourglass, PanelLeftClose, PanelLeftOpen, XCircle, Zap } from "lucide-react";
import { api, refreshAll, useData, type Me } from "@/lib/client";
import { formatDuration, formatMon, payFor } from "@/lib/money";
import { Badge, Button, Card, ErrorNote, Logo, Spinner, TxLink, cx } from "@/components/ui";
import { taskTypeLabel } from "@/components/ProjectCard";
import { QualityBreakdown } from "@/components/QualityBreakdown";
import type { QualityAssessment } from "@/lib/quality";
import { comparisonCriteria, validComparisonCriteria, type ComparisonCriteria } from "@/lib/comparison";

type Payload = Record<string, unknown>;
type NextTask = {
  project: {
    slug: string;
    title: string;
    instructions: string;
    taskType: "compare" | "classify" | "rate";
    hourlyRate: number;
    maxMinutes: number;
    reviewMode: "auto" | "manual";
    estMinutes: number;
  };
  task: { id: number; payload: Payload; startedAt: number } | null;
  serverNow: number;
  remaining: number;
  timer: { running: boolean; elsewhere: { slug: string; title: string } | null };
};
type Result = {
  quality: QualityAssessment | null;
  status: "approved" | "rejected" | "pending_review";
  note: string | null;
  amount: number;
  timeSpent: number;
  billed: number;
  capped: boolean;
  payment: { status: string; txHash: string | null; paidOut: boolean; error: string | null } | null;
};

export default function TaskPage() {
  const { slug } = useParams<{ slug: string }>();
  const me = useData<Me>("/api/me");
  const [data, setData] = useState<NextTask | null>(null);
  const [answer, setAnswer] = useState<Record<string, unknown>>({});
  const [offset, setOffset] = useState(0); // server clock minus local clock
  const [elapsed, setElapsed] = useState(0);
  const [session, setSession] = useState({ earned: 0, seconds: 0 });
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [showGuide, setShowGuide] = useState(true);

  const loadNext = useCallback(async () => {
    const next = await api<NextTask>(`/api/tasks/next?project=${encodeURIComponent(slug)}`);
    setOffset(next.serverNow - Date.now());
    setData(next);
    setAnswer({});
  }, [slug]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadNext().catch((e) => setError((e as Error).message));
  }, [loadNext]);

  // Follow the timesheet's timer: pausing it there stops work here too.
  useEffect(() => {
    const sync = () =>
      api<NextTask>(`/api/tasks/next?project=${encodeURIComponent(slug)}`)
        .then((n) => setData((d) => (d ? { ...d, timer: n.timer } : d)))
        .catch(() => {});
    const t = setInterval(sync, 3000);
    window.addEventListener("focus", sync);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", sync);
    };
  }, [slug]);

  const startedAt = data?.task?.startedAt ?? null;
  const timerRunning = data?.timer.running ?? false;
  useEffect(() => {
    if (!startedAt || !timerRunning) return;
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() + offset - startedAt) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [startedAt, offset, timerRunning]);

  async function submit() {
    if (!data?.task) return;
    setSending(true);
    setError(null);
    try {
      const r = await api<Result>("/api/tasks/submit", { body: { taskId: data.task.id, answer } });
      setResult(r);
      setSession((s) => ({
        seconds: s.seconds + (r.status === "rejected" ? 0 : r.billed),
        earned: s.earned + (r.status === "approved" && r.payment?.status === "confirmed" ? r.amount : 0),
      }));
      await loadNext();
      refreshAll();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  if (!data || !me.data) {
    return error ? (
      <div className="mx-auto max-w-md p-10">
        <ErrorNote>{error}</ErrorNote>
      </div>
    ) : (
      <Spinner />
    );
  }

  const { project, task } = data;
  const noWallet = !me.data.user.walletAddress;
  const cap = project.maxMinutes * 60;
  const billable = Math.min(elapsed, cap);
  const accrued = payFor(project.hourlyRate, billable);
  const capped = elapsed >= cap;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 flex h-16 items-center gap-4 border-b border-line bg-white px-4 sm:px-6">
        <Link href={`/timesheet/${slug}`} title="Back to timesheet" className="flex items-center gap-1 rounded-lg p-1.5 text-muted hover:bg-canvas hover:text-ink">
          <ChevronLeft className="size-5" />
        </Link>
        <Logo compact />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{project.title}</p>
          <p className="text-xs text-muted">
            {taskTypeLabel[project.taskType]} · {formatMon(project.hourlyRate)} MON/hr · {data.remaining} tasks left
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          {task && (
            <span
              className={cx(
                "hidden items-center gap-1.5 rounded-full border px-3 py-1 text-sm tabular-nums sm:inline-flex",
                capped ? "border-amber-200 bg-amber-50 text-amber-700" : "border-line text-muted",
              )}
              title={`Billable time is capped at ${project.maxMinutes} minutes per task`}
            >
              <Clock className="size-3.5" /> {formatDuration(billable)}
              <span className="text-xs opacity-70">/ {project.maxMinutes}m</span>
            </span>
          )}
          {task && (
            <span className="hidden rounded-full border border-line px-3 py-1 text-sm tabular-nums sm:inline">
              <span className="text-muted">This task </span>
              <span className="font-semibold">{formatMon(accrued)} MON</span>
            </span>
          )}
          <span className="rounded-full bg-money-soft px-3 py-1 text-sm font-semibold text-money tabular-nums">
            Session +{formatMon(session.earned)} MON
          </span>
        </div>
      </header>

      {result && <ResultBanner result={result} explorer={me.data.chain.explorer} onClose={() => setResult(null)} />}

      <div className="flex flex-1">
        {showGuide && (
          <aside className="hidden w-80 shrink-0 border-r border-line bg-white p-5 lg:block">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <BookOpen className="size-4" /> Instructions
              </h2>
              <button onClick={() => setShowGuide(false)} className="rounded p-1 text-muted hover:bg-canvas">
                <PanelLeftClose className="size-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-muted">{project.instructions}</p>
            <div className="mt-6 space-y-2 rounded-xl bg-canvas p-4 text-sm">
              <p className="font-medium">How you&apos;re paid</p>
              <p className="text-muted">
                {formatMon(project.hourlyRate)} MON/hr for the time you spend on each task, measured from the moment it opens.
                Up to {project.maxMinutes} minutes per task are billable.
              </p>
              {project.reviewMode === "auto" ? (
                <p className="text-muted">
                  Work that passes automatic quality checks is paid in MON on Monad within seconds. Some tasks are hidden
                  quality checks.
                </p>
              ) : (
                <p className="text-muted">Your submission goes to expert review and is paid the moment it&apos;s approved.</p>
              )}
            </div>
          </aside>
        )}

        <main className="flex-1 px-4 py-8 sm:px-8">
          <div className="mx-auto max-w-4xl space-y-5">
            {!showGuide && (
              <button
                onClick={() => setShowGuide(true)}
                className="hidden items-center gap-2 text-sm text-muted hover:text-ink lg:inline-flex"
              >
                <PanelLeftOpen className="size-4" /> Show instructions
              </button>
            )}

            {noWallet && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                Add your payout wallet in{" "}
                <Link href="/profile" className="font-medium underline">
                  Profile
                </Link>{" "}
                to get paid.
              </div>
            )}
            {task && capped && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                You&apos;ve reached the {project.maxMinutes}-minute billable cap for this task. Submit when you&apos;re ready;
                extra time isn&apos;t paid.
              </div>
            )}

            {task && !data.timer.running ? (
              <Card className="p-10 text-center">
                <Clock className="mx-auto size-10 text-muted" />
                {data.timer.elsewhere ? (
                  <>
                    <h2 className="mt-4 text-lg font-semibold">You&apos;re working on another project</h2>
                    <p className="mt-1 text-sm text-muted">
                      Your timer is running on &quot;{data.timer.elsewhere.title}&quot;. Pause it there to work here.
                    </p>
                    <Link href={`/timesheet/${data.timer.elsewhere.slug}`} className="mt-6 inline-block">
                      <Button variant="secondary">Open that timesheet</Button>
                    </Link>
                  </>
                ) : (
                  <>
                    <h2 className="mt-4 text-lg font-semibold">Timer paused</h2>
                    <p className="mt-1 text-sm text-muted">Start or resume the timer on the timesheet to keep tasking.</p>
                    <Link href={`/timesheet/${slug}`} className="mt-6 inline-block">
                      <Button>Go to timesheet</Button>
                    </Link>
                  </>
                )}
              </Card>
            ) : !task ? (
              <Card className="p-10 text-center">
                <CheckCircle2 className="mx-auto size-10 text-money" />
                <h2 className="mt-4 text-lg font-semibold">You&apos;ve finished every task in this project</h2>
                <p className="mt-1 text-sm text-muted">New tasks will show up here when they&apos;re added.</p>
                {session.seconds > 0 && (
                  <p className="mt-3 text-sm">
                    This session: <span className="font-semibold">{formatDuration(session.seconds)}</span> billable ·{" "}
                    <span className="font-semibold text-money">{formatMon(session.earned)} MON</span> paid
                  </p>
                )}
                <div className="mt-6 flex justify-center gap-3">
                  <Link href="/projects">
                    <Button variant="secondary">Other projects</Button>
                  </Link>
                  <Link href="/earnings">
                    <Button>My earnings</Button>
                  </Link>
                </div>
              </Card>
            ) : (
              <>
                {project.taskType === "compare" && <CompareTask p={task.payload} answer={answer} set={setAnswer} />}
                {project.taskType === "classify" && <ClassifyTask p={task.payload} answer={answer} set={setAnswer} />}
                {project.taskType === "rate" && <RateTask p={task.payload} answer={answer} set={setAnswer} />}

                <ErrorNote>{error}</ErrorNote>
                <div className="flex items-center justify-between">
                  <p className="text-xs text-muted">Task #{task.id}</p>
                  <Button onClick={submit} loading={sending} disabled={noWallet || (project.taskType === "compare" && !validComparisonCriteria(answer.criteria))} className="min-w-40">
                    Submit
                  </Button>
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

type TaskProps = { p: Payload; answer: Record<string, unknown>; set: (a: Record<string, unknown>) => void };

function CompareTask({ p, answer, set }: TaskProps) {
  const rationale = String(answer.rationale ?? "");
  const criteria = (answer.criteria ?? {}) as Partial<ComparisonCriteria>;
  return (
    <>
      <Card className="p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">User request</p>
        <p className="mt-2 text-[15px] leading-relaxed">{String(p.prompt)}</p>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {(["A", "B"] as const).map((k) => {
          const selected = answer.choice === k;
          return (
            <button
              key={k}
              onClick={() => set({ ...answer, choice: k })}
              className={cx(
                "rounded-2xl border bg-white p-5 text-left transition-all",
                selected ? "border-brand ring-4 ring-brand/10" : "border-line hover:border-[#cfcfd8]",
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Response {k}</span>
                <span
                  className={cx(
                    "grid size-5 place-items-center rounded-full border",
                    selected ? "border-brand bg-brand text-white" : "border-line",
                  )}
                >
                  {selected && <span className="size-1.5 rounded-full bg-white" />}
                </span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#2a2a31]">{String(p[`response${k}`])}</p>
            </button>
          );
        })}
      </div>
      <Card className="p-5">
        <h2 className="text-sm font-semibold">Model comparison criteria</h2>
        <p className="mt-1 text-xs text-muted">Rate each dimension before choosing the overall response.</p>
        <div className="mt-4 space-y-4">
          {comparisonCriteria.map(({ key, label, description }) => (
            <fieldset key={key}>
              <legend className="text-sm font-medium">{label}</legend>
              <p className="text-xs text-muted">{description}</p>
              <div className="mt-2 flex gap-2">
                {(["A", "B", "tie"] as const).map((value) => (
                  <button key={value} type="button" aria-pressed={criteria[key] === value}
                    onClick={() => set({ ...answer, criteria: { ...criteria, [key]: value } })}
                    className={cx("rounded-lg border px-4 py-2 text-sm", criteria[key] === value ? "border-brand bg-brand-soft text-brand" : "border-line")}>
                    {value === "tie" ? "Tie" : `Response ${value}`}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      </Card>
      <Card className="p-5">
        <label className="text-sm font-semibold">Rationale</label>
        <p className="text-xs text-muted">Explain your choice concretely: what is wrong or missing in the other response?</p>
        <textarea
          value={rationale}
          onChange={(e) => set({ ...answer, rationale: e.target.value })}
          rows={4}
          className="mt-3 w-full resize-y rounded-xl border border-line p-3 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
          placeholder="Response A is better because…"
        />
        <p className={cx("mt-1 text-right text-xs", rationale.trim().length >= 40 ? "text-money" : "text-muted")}>
          {rationale.trim().length}/40
        </p>
      </Card>
    </>
  );
}

function ClassifyTask({ p, answer, set }: TaskProps) {
  const options = p.options as string[];
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const o = options[Number(e.key) - 1];
      if (o) set({ label: o });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [options, set]);
  return (
    <Card className="p-6">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">Customer review</p>
      <blockquote className="mt-3 border-l-2 border-brand pl-4 text-lg leading-relaxed">{String(p.text)}</blockquote>
      <p className="mt-8 text-sm font-semibold">What is the overall sentiment?</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {options.map((o, i) => (
          <button
            key={o}
            onClick={() => set({ label: o })}
            className={cx(
              "flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium transition-all",
              answer.label === o ? "border-brand bg-brand-soft text-brand ring-4 ring-brand/10" : "border-line hover:border-[#cfcfd8]",
            )}
          >
            {o}
            <kbd className="rounded border border-line bg-white px-1.5 text-xs text-muted">{i + 1}</kbd>
          </button>
        ))}
      </div>
    </Card>
  );
}

function RateTask({ p, answer, set }: TaskProps) {
  const comment = String(answer.comment ?? "");
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Source (English)</p>
          <p className="mt-2 leading-relaxed">{String(p.source)}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Translation (Turkish)</p>
          <p className="mt-2 leading-relaxed">{String(p.translation)}</p>
        </Card>
      </div>
      <Card className="p-5">
        <p className="text-sm font-semibold">Translation quality</p>
        <div className="mt-3 flex gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              onClick={() => set({ ...answer, score: n })}
              className={cx(
                "size-12 rounded-xl border text-sm font-semibold transition-all",
                answer.score === n ? "border-brand bg-brand text-white" : "border-line hover:border-[#cfcfd8]",
              )}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="mt-1 flex w-[17rem] justify-between text-xs text-muted">
          <span>Unusable</span>
          <span>Flawless</span>
        </div>
        <label className="mt-5 block text-sm font-semibold">Comment</label>
        <textarea
          value={comment}
          onChange={(e) => set({ ...answer, comment: e.target.value })}
          rows={3}
          className="mt-2 w-full resize-y rounded-xl border border-line p-3 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
          placeholder="Is the meaning preserved? Which word is wrong?"
        />
        <p className={cx("mt-1 text-right text-xs", comment.trim().length >= 30 ? "text-money" : "text-muted")}>
          {comment.trim().length}/30
        </p>
      </Card>
    </>
  );
}

function ResultBanner({ result, explorer, onClose }: { result: Result; explorer: string | null; onClose: () => void }) {
  const paid = result.status === "approved" && result.payment?.status === "confirmed";
  const tone =
    result.status === "rejected" || result.payment?.status === "failed"
      ? "border-red-200 bg-red-50 text-red-800"
      : result.status === "pending_review"
        ? "border-amber-200 bg-amber-50 text-amber-800"
        : "border-[#cfe5d9] bg-money-soft text-[#3a6f56]";
  return (
    <div className={cx("animate-rise border-b px-6 py-3", tone)}>
      <div className="mx-auto max-w-4xl">
      <div className="flex items-center gap-3 text-sm">
        {result.status === "rejected" ? (
          <XCircle className="size-5 shrink-0" />
        ) : result.status === "pending_review" ? (
          <Hourglass className="size-5 shrink-0" />
        ) : (
          <Zap className="size-5 shrink-0" />
        )}
        <div className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          {paid && (
            <>
              <span className="font-semibold">+{formatMon(result.amount)} MON</span>
              <span>
                for {formatDuration(result.billed)} ·{" "}
                {result.payment!.paidOut ? "sent to your MetaMask wallet" : "added to your vault balance"}
              </span>
              <TxLink hash={result.payment!.txHash} explorer={explorer} />
            </>
          )}
          {result.status === "approved" && result.payment?.status === "failed" && (
            <span>Approved, but the payout couldn&apos;t be written on-chain ({result.payment.error}). Retry it from Earnings.</span>
          )}
          {result.status === "pending_review" && (
            <span>
              Sent for review: {formatDuration(result.billed)} logged. You&apos;ll be paid {formatMon(result.amount)} MON the
              moment it&apos;s approved.
            </span>
          )}
          {result.status === "rejected" && <span>Submission rejected: {result.note}</span>}
          {paid && result.note && <Badge tone="green">{result.note}</Badge>}
        </div>
        <button onClick={onClose} className="text-xs opacity-70 hover:opacity-100">
          Dismiss
        </button>
      </div>
      <QualityBreakdown quality={result.quality} />
      </div>
    </div>
  );
}
