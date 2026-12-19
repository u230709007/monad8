"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, Copy, ExternalLink, Info, Pause, Play, Square } from "lucide-react";
import { api, refreshAll } from "@/lib/client";
import { formatMon } from "@/lib/money";
import { ErrorNote, Spinner, cx } from "@/components/ui";

type Session = {
  id: number;
  code: string;
  title: string;
  startedAt: number;
  endedAt: number | null;
  seconds: number;
  running: boolean;
  tasks: number;
  earned: number;
  pending: number;
};
type Sheet = {
  project: { slug: string; title: string; summary: string; hourlyRate: number; reviewMode: "auto" | "manual" };
  current: Session | null;
  sessions: Session[];
  dailyLimit: { used: number; limit: number };
  serverNow: number;
};

export default function TimesheetPage() {
  const { slug } = useParams<{ slug: string }>();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [loadedAt, setLoadedAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<"guide" | "pay" | null>(null);
  const [copied, setCopied] = useState(false);

  const apply = useCallback((s: Sheet) => {
    setSheet(s);
    setLoadedAt(Date.now());
    setTitle((t) => (s.current ? s.current.title : t));
  }, []);

  const load = useCallback(async () => {
    try {
      apply(await api<Sheet>(`/api/timesheet?project=${encodeURIComponent(slug)}`));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [slug, apply]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // Pick up tasks submitted in the workspace tab.
    const poll = setInterval(load, 15000);
    window.addEventListener("focus", load);
    return () => {
      clearInterval(poll);
      window.removeEventListener("focus", load);
    };
  }, [load]);

  const running = Boolean(sheet?.current?.running);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);

  async function act(action: "start" | "pause" | "end" | "rename", extra?: { title?: string }) {
    setBusy(true);
    setError(null);
    try {
      apply(await api<Sheet>("/api/timesheet", { body: { project: slug, action, ...extra } }));
      setNow(Date.now());
      refreshAll();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!sheet) {
    return (
      <div className="min-h-screen pt-32">{error ? <div className="mx-auto max-w-md"><ErrorNote>{error}</ErrorNote></div> : <Spinner />}</div>
    );
  }

  const { project, current, dailyLimit } = sheet;
  const live = running ? Math.max(0, Math.floor((now - loadedAt) / 1000)) : 0;
  const elapsed = (current?.seconds ?? 0) + live;
  const limitPct = Math.min(100, Math.round(((dailyLimit.used + live) / dailyLimit.limit) * 100));
  const limitReached = limitPct >= 100;
  const defaultTitle = `${project.title} - ${new Date().toISOString().slice(0, 10)} - Session #${
    sheet.sessions.filter((s) => new Date(s.startedAt).toDateString() === new Date().toDateString()).length + 1
  }`;
  const totals = sheet.sessions.reduce(
    (a, s) => ({ seconds: a.seconds + s.seconds + (s.running ? live : 0), earned: a.earned + s.earned, pending: a.pending + s.pending }),
    { seconds: 0, earned: 0, pending: 0 },
  );

  return (
    <div className="relative min-h-screen bg-canvas text-ink">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[720px] bg-[linear-gradient(100deg,#F3E6DD_0%,#EEF1EC_40%,#E3EAF2_70%,#D6E1EE_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-[320px] h-[400px] bg-gradient-to-b from-transparent to-canvas" />

      <div className="relative mx-auto max-w-[1340px] px-6 pb-20 pt-[110px]">
        <Link href="/" className="mb-4 inline-flex items-center gap-1 text-sm text-black/50 hover:text-black">
          <ChevronLeft className="size-4" /> Home
        </Link>
        <h1 className="text-[40px] font-semibold tracking-tight">{project.title} <span className="text-brand">timesheet</span></h1>
        <p className="mt-3 max-w-5xl text-lg leading-relaxed text-black/65">
          To track your hours, start the timer when you begin tasking and pause it whenever you take a break. For accurate time
          tracking and payment, keep your browser open while the timer is running.
        </p>

        <div className="mt-5 flex gap-4">
          <PillButton active={panel === "guide"} onClick={() => setPanel(panel === "guide" ? null : "guide")}>
            Project Guideline
          </PillButton>
          <PillButton active={panel === "pay"} onClick={() => setPanel(panel === "pay" ? null : "pay")}>
            Pay Terms
          </PillButton>
        </div>
        {panel && (
          <div className="mt-4 max-w-3xl rounded-2xl border border-black/10 bg-white/80 p-5 text-[15px] leading-relaxed text-black/75 backdrop-blur">
            {panel === "guide" ? (
              <p>
                {project.summary} Open the workspace to see the full instructions next to each task.
              </p>
            ) : (
              <ul className="list-disc space-y-1 pl-5">
                <li>{formatMon(project.hourlyRate)} MON/hr for the time you spend on tasks while the timer runs.</li>
                <li>
                  {project.reviewMode === "auto"
                    ? "Work that passes automatic quality checks is paid in MON on Monad within seconds."
                    : "Work goes to expert review and is paid in MON on Monad the moment it's approved."}
                </li>
                <li>You can track up to {Math.round(dailyLimit.limit / 3600)} hours a day across all projects.</li>
              </ul>
            )}
          </div>
        )}

        <h2 className="mt-7 text-2xl text-black/70">Active session</h2>
        <div className="mt-2 flex h-6 items-center gap-2 font-mono text-[15px] text-black/70">
          {current ? (
            <>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(current.code);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="text-brand hover:text-brand-strong"
                title="Copy session ID"
              >
                <Copy className="size-4" />
              </button>
              {current.code}
              {copied && <span className="font-sans text-xs text-black/50">Copied</span>}
            </>
          ) : (
            <span className="font-sans text-black/45">No session yet. Start the timer to open one.</span>
          )}
        </div>

        {/* Timer card */}
        <div className="mt-6 rounded-2xl border border-black/10 bg-white px-6 py-12 shadow-sm">
          <div className="mx-auto max-w-[624px]">
            <p className="text-lg text-black/70">Task Rate: {formatMon(project.hourlyRate)} MON/hr</p>
            <p className={cx("mt-8 text-center font-semibold tabular-nums tracking-wider", "text-[64px] sm:text-[88px]")}>
              {clock(elapsed)}
            </p>

            <label className="mt-8 block text-lg text-black/70" htmlFor="session-title">
              Session Title
            </label>
            <input
              id="session-title"
              value={title || (current ? current.title : defaultTitle)}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => current && title.trim() && title !== current.title && act("rename", { title })}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              className="mt-2 h-14 w-full rounded-lg border border-black/15 px-4 text-xl outline-none focus:border-brand focus:ring-2 focus:ring-brand/25"
            />

            <p className="mt-14 flex items-center justify-center gap-2 text-lg text-black/65">
              Daily tracking used <span className={cx("font-semibold", limitReached ? "text-red-600" : "text-black")}>{limitPct}%</span>
              <span title={`You can track up to ${Math.round(dailyLimit.limit / 3600)} hours a day across all projects.`}>
                <Info className="size-5" />
              </span>
            </p>

            {error && (
              <div className="mt-4">
                <ErrorNote>{error}</ErrorNote>
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center justify-center gap-5">
              {running ? (
                <button
                  onClick={() => act("pause")}
                  disabled={busy}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-ink px-6 text-lg font-medium text-white hover:bg-ink/85 disabled:opacity-50"
                >
                  <Pause className="size-5 fill-current" /> Pause Timer
                </button>
              ) : (
                <button
                  onClick={() => act("start", { title: current ? undefined : title || defaultTitle })}
                  disabled={busy || limitReached}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-lg font-medium text-white hover:bg-brand-strong disabled:opacity-50"
                >
                  <Play className="size-5 fill-current" /> {current ? "Resume Timer" : "Start Timer"}
                </button>
              )}
              <a
                href={`/task/${project.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-12 items-center gap-2 rounded-full border border-black/25 px-5 text-lg font-medium hover:bg-ink/85/5"
              >
                Go to Workspace <ExternalLink className="size-4" />
              </a>
            </div>
            {!running && (
              <p className="mt-4 text-center text-sm text-black/50">Tasks only count toward a session while its timer runs.</p>
            )}
            {current && (
              <div className="mt-6 text-center">
                <button
                  onClick={() => {
                    if (confirm("End this session? You can start a new one at any time.")) {
                      setTitle("");
                      act("end");
                    }
                  }}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 text-base text-black/60 underline underline-offset-4 hover:text-black"
                >
                  <Square className="size-3.5" /> End Session
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Session history */}
        <div className="mt-10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-2xl font-semibold">Your Sessions</h2>
            <p className="text-black/60">
              Total <span className="font-semibold text-black tabular-nums">{hours(totals.seconds)}</span> ·{" "}
              <span className="font-semibold text-money tabular-nums">{formatMon(totals.earned)} MON</span> earned
              {totals.pending > 0 && <span className="tabular-nums"> · {formatMon(totals.pending)} MON in review</span>}
            </p>
          </div>
          <div className="mt-4 overflow-hidden rounded-2xl border border-black/10 bg-white">
            {sheet.sessions.length === 0 ? (
              <p className="px-6 py-12 text-center text-black/50">Your sessions and what you earned in each will show up here.</p>
            ) : (
              <table className="w-full text-left">
                <thead className="border-b border-black/10 bg-black/[0.02] text-sm text-black/55">
                  <tr>
                    <th className="px-6 py-3 font-medium">Session</th>
                    <th className="hidden px-4 py-3 font-medium md:table-cell">Date</th>
                    <th className="px-4 py-3 text-right font-medium">Time</th>
                    <th className="hidden px-4 py-3 text-right font-medium sm:table-cell">Tasks</th>
                    <th className="px-6 py-3 text-right font-medium">Earnings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/5">
                  {sheet.sessions.map((s) => {
                    const secs = s.seconds + (s.running ? live : 0);
                    return (
                      <tr key={s.id} className={cx(s.id === current?.id && "bg-brand/[0.04]")}>
                        <td className="px-6 py-4">
                          <p className="flex items-center gap-2 font-medium">
                            {s.running && <span className="size-2 animate-pulse rounded-full bg-brand" />}
                            <span className="truncate">{s.title}</span>
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-black/40">
                            {s.code.slice(0, 12)}
                            {s.endedAt ? "" : s.running ? " · running" : " · paused"}
                          </p>
                        </td>
                        <td className="hidden whitespace-nowrap px-4 py-4 text-black/60 md:table-cell">
                          {new Date(s.startedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-right font-medium tabular-nums">{clock(secs)}</td>
                        <td className="hidden px-4 py-4 text-right tabular-nums text-black/60 sm:table-cell">{s.tasks}</td>
                        <td className="whitespace-nowrap px-6 py-4 text-right">
                          <p className="font-semibold text-money tabular-nums">{formatMon(s.earned)} MON</p>
                          {s.pending > 0 && <p className="text-xs text-amber-700 tabular-nums">+{formatMon(s.pending)} MON in review</p>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function PillButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cx(
        "h-10 rounded-full border px-4 text-[17px] transition-colors",
        active ? "border-black/60 bg-white" : "border-black/25 bg-white/40 hover:bg-white/70",
      )}
    >
      {children}
    </button>
  );
}

function clock(total: number) {
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

function hours(total: number) {
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}
