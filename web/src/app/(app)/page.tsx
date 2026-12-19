"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Banknote,
  ChevronLeft,
  ChevronRight,
  Flame,
  Gauge,
  Laptop,
  Megaphone,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { useData, type LedgerEntry, type Me, type Project } from "@/lib/client";
import { formatMon, shortAddress } from "@/lib/money";
import { Avatar } from "@/components/Shell";
import { Spinner, cx } from "@/components/ui";

type Notice = { icon: LucideIcon; tone: string; title: string; body: string; href?: string };

export default function HomePage() {
  const me = useData<Me>("/api/me");
  const projects = useData<{ projects: Project[] }>("/api/projects");
  const earnings = useData<{ ledger: LedgerEntry[] }>("/api/earnings");
  const [noticeIdx, setNoticeIdx] = useState(0);
  const [hideNotices, setHideNotices] = useState(false);

  const ledger = useMemo(() => earnings.data?.ledger ?? [], [earnings.data]);
  const months = useMemo(() => monthlyEarnings(ledger), [ledger]);
  const streak = useMemo(() => streaks(ledger), [ledger]);

  if (!me.data || !projects.data) {
    return (
      <div className="min-h-screen pt-32 text-ink/60">
        <Spinner />
      </div>
    );
  }

  const { user, summary } = me.data;
  const list = projects.data.projects;
  const current = list.find((p) => p.remaining > 0 && p.remaining < p.totalTasks) ?? list.find((p) => p.remaining > 0) ?? list[0];
  const queue = current ? list.indexOf(current) + 1 : 0;

  const notices: Notice[] = [];
  const identity = (me.data as Me & { identity?: unknown }).identity;
  if (identity == null)
    notices.push({
      icon: ShieldCheck,
      tone: "bg-amber-50 text-amber-600",
      title: "Verify your identity",
      body: "Paid work needs one verified account per person. Verify once to start tasking.",
      href: "/verify",
    });
  if (summary.pendingReview > 0)
    notices.push({
      icon: ShieldCheck,
      tone: "bg-sky-50 text-sky-600",
      title: "Work in review",
      body: `${formatMon(summary.pendingReview)} MON is waiting for an expert reviewer. It's paid the moment it's approved.`,
      href: "/earnings",
    });
  const lastPayout = ledger.find((l) => l.kind === "earning" && l.status === "confirmed");
  if (lastPayout)
    notices.push({
      icon: Banknote,
      tone: "bg-emerald-50 text-emerald-600",
      title: "Payout settled on Monad",
      body: `+${formatMon(lastPayout.amount)} MON from ${lastPayout.project ?? "a task"} landed in your wallet.`,
      href: "/earnings",
    });
  notices.push({
    icon: Megaphone,
    tone: "bg-brand-soft text-brand",
    title: "Hourly pay, settled in seconds",
    body: "Start the timer on your timesheet, task in the workspace, and approved time is paid in MON on Monad.",
  });
  const notice = notices[Math.min(noticeIdx, notices.length - 1)];

  return (
    <div className="relative min-h-screen overflow-hidden bg-canvas text-ink">
      {/* Hero gradient */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[900px] bg-[radial-gradient(ellipse_at_15%_0%,#F3E1D6_0%,transparent_50%),radial-gradient(ellipse_at_85%_5%,#D9E4F0_0%,transparent_55%),radial-gradient(ellipse_at_50%_30%,#E6EEE8_0%,transparent_70%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-[500px] h-[400px] bg-gradient-to-b from-transparent to-canvas" />

      <div className="relative mx-auto max-w-[1280px] px-6 pb-20 pt-[200px]">
        {/* Identity */}
        <div className="flex flex-wrap items-center gap-6">
          <Avatar name={user.name} size={200} />
          <div className="min-w-0">
            <h1 className="text-5xl font-bold tracking-tight sm:text-7xl">{user.name}</h1>
            <p className="mt-2 text-xl text-ink/80 sm:text-2xl" title={user.walletAddress ?? ""}>
              {user.name.startsWith("0x") ? "Contributor" : <span className="font-mono">{shortAddress(user.walletAddress)}</span>}
              <span className="text-ink/50"> · Paid on Monad</span>
            </p>
          </div>
        </div>

        {/* What's new */}
        {!hideNotices && notice && (
          <section className="mt-14">
            <div className="mb-4 flex items-center justify-between px-8">
              <h2 className="text-2xl font-semibold text-ink/80">Latest for you</h2>
              <Link href="/earnings" className="flex items-center gap-1 text-lg font-semibold text-brand hover:text-brand">
                See all <ChevronRight className="size-5" />
              </Link>
            </div>
            <div className="relative flex items-center gap-5 rounded-3xl border border-line bg-white p-7 shadow-[0_1px_3px_rgba(46,50,56,0.06)]">
              <span className={cx("grid size-12 shrink-0 place-items-center rounded-full", notice.tone)}>
                <notice.icon className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xl font-semibold">{notice.title}</p>
                <p className="mt-1.5 text-ink/80">
                  {notice.body}{" "}
                  {notice.href && (
                    <Link href={notice.href} className="text-brand hover:underline">
                      Open
                    </Link>
                  )}
                </p>
              </div>
              <div className="flex flex-col items-end justify-between self-stretch">
                <button onClick={() => setHideNotices(true)} className="text-ink/60 hover:text-ink" aria-label="Dismiss">
                  <X className="size-6" />
                </button>
                <div className="flex items-center gap-1 text-sm">
                  {notices.length > 1 && (
                    <button
                      onClick={() => setNoticeIdx((i) => (i - 1 + notices.length) % notices.length)}
                      className="text-ink/50 hover:text-ink"
                      aria-label="Previous"
                    >
                      <ChevronLeft className="size-4" />
                    </button>
                  )}
                  <span className="tabular-nums">
                    {Math.min(noticeIdx, notices.length - 1) + 1} / {notices.length}
                  </span>
                  {notices.length > 1 && (
                    <button
                      onClick={() => setNoticeIdx((i) => (i + 1) % notices.length)}
                      className="text-ink/50 hover:text-ink"
                      aria-label="Next"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Current project */}
        {current && (
          <section className="mt-14">
            <div className="mb-4 flex items-center justify-between px-8">
              <h2 className="text-2xl font-semibold text-ink/80">
                Your Project <span className="font-normal text-ink/50">#{queue} in your queue</span>
              </h2>
              <Link href="/projects" className="flex items-center gap-1 text-lg font-semibold text-brand hover:text-brand">
                All projects <ChevronRight className="size-5" />
              </Link>
            </div>
            <div className="grid gap-8 rounded-3xl border border-line bg-white p-10 shadow-[0_1px_3px_rgba(46,50,56,0.06)] lg:grid-cols-[1fr_auto] lg:items-center">
              <div className="max-w-xl">
                <h3 className="text-4xl font-bold tracking-tight">{current.title}</h3>
                <p className="mt-5 text-lg leading-relaxed text-ink/75">{current.summary}</p>
                <div className="mt-6 space-y-3 text-[17px]">
                  <p className="flex items-center gap-2">
                    <Laptop className="size-5 text-brand" />
                    <span className="font-semibold text-brand">Tasks left</span>
                    <span className="text-ink/80">
                      · {current.remaining} of {current.totalTasks} · ~{current.estMinutes} min each
                    </span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Zap className="size-5 text-brand" />
                    <span className="font-semibold text-brand">{current.reviewMode === "auto" ? "Instant pay" : "Expert review"}</span>
                    <span className="text-ink/80">
                      · {current.reviewMode === "auto" ? "Paid in MON on Monad within seconds" : "Paid the moment it's approved"}
                    </span>
                  </p>
                </div>
                <div className="mt-8 flex flex-wrap gap-4">
                  <Link
                    href={`/timesheet/${current.slug}`}
                    className="inline-flex h-14 items-center rounded-full bg-brand px-7 text-lg font-medium text-white hover:bg-brand-strong"
                  >
                    {current.remaining < current.totalTasks ? "Continue Tasking" : "Start Tasking"}
                  </Link>
                  <Link
                    href="/projects"
                    className="inline-flex h-14 items-center rounded-full border border-ink/20 px-6 text-lg font-medium hover:bg-ink/5"
                  >
                    Project Details
                  </Link>
                </div>
              </div>
              <div className="flex items-center gap-5 lg:pr-24">
                <span className="grid size-14 place-items-center rounded-full bg-brand-soft">
                  <Banknote className="size-7 text-ink/80" />
                </span>
                <p className="text-5xl font-bold tabular-nums">
                  {formatMon(current.hourlyRate)} MON <span className="text-3xl font-normal text-ink/70">/hr</span>
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Widgets */}
        <section className="mt-10 grid gap-8 lg:grid-cols-[2fr_3fr]">
          <Widget icon={Gauge} iconTone="bg-lime-50 text-lime-700" title="Quality">
            <div className="grid grid-cols-2 gap-6">
              <Metric label="Approval rate" value={summary.approvalRate == null ? "—" : `${Math.round(summary.approvalRate * 100)}%`} />
              <Metric label="Tasks submitted" value={String(summary.tasksDone)} />
              <Metric label="Hours this week" value={summary.hoursWeek.toFixed(1)} />
              <Metric label="In review" value={`${formatMon(summary.pendingReview)} MON`} />
            </div>
          </Widget>

          <Widget icon={Banknote} iconTone="bg-brand-soft text-brand" title="Earnings" href="/earnings">
            <div className="flex h-full gap-8">
              <div className="shrink-0">
                <p className="text-4xl font-bold tabular-nums">{formatMon(months.reduce((s, m) => s + m.amount, 0), 0)} MON</p>
                <p className="mt-2 text-ink/70">
                  Earnings from
                  <br />
                  {months[0].label} to {months[months.length - 1].label} {new Date().getFullYear()}
                </p>
              </div>
              <EarningsBars months={months} />
            </div>
          </Widget>
        </section>

        <section className="mt-8 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
          <Widget icon={Flame} iconTone="bg-brand-soft text-brand" title="Tasking Streak">
            <div className="divide-y divide-line">
              <StreakRow label="Current Streak" days={streak.current} />
              <StreakRow label="Highest Streak" days={streak.best} />
            </div>
          </Widget>
          <Widget icon={Wallet} iconTone="bg-emerald-50 text-emerald-600" title="Payouts" href="/earnings">
            <div className="space-y-5">
              <Metric label="Payable balance" value={`${formatMon(summary.payable)} MON`} />
              <Metric label="Lifetime earnings" value={`${formatMon(summary.lifetime)} MON`} />
              <p className="text-sm text-ink/50">No weekly payday: approved time settles on Monad within seconds.</p>
            </div>
          </Widget>
          <Widget icon={Sparkles} iconTone="bg-sky-50 text-sky-600" title="More Projects" href="/projects">
            <ul className="space-y-4">
              {list.slice(0, 3).map((p) => (
                <li key={p.id}>
                  <Link href={`/timesheet/${p.slug}`} className="group flex items-center justify-between gap-3">
                    <span className="truncate text-lg font-medium group-hover:text-brand">{p.title}</span>
                    <span className="shrink-0 text-ink/60 tabular-nums">{formatMon(p.hourlyRate, 0)} MON/hr</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Widget>
        </section>
      </div>
    </div>
  );
}

function Widget({
  icon: Icon,
  iconTone,
  title,
  href,
  children,
}: {
  icon: LucideIcon;
  iconTone: string;
  title: string;
  href?: string;
  children: React.ReactNode;
}) {
  const head = (
    <div className="flex items-center gap-4 bg-[#F4F3EF] px-8 py-5">
      <span className={cx("grid size-12 place-items-center rounded-full", iconTone)}>
        <Icon className="size-6" />
      </span>
      <h3 className="text-2xl font-semibold">{title}</h3>
      {href && <ChevronRight className="ml-auto size-5 text-ink/40" />}
    </div>
  );
  return (
    <div className="flex flex-col overflow-hidden rounded-3xl border border-line bg-white shadow-[0_1px_3px_rgba(46,50,56,0.06)]">
      {href ? (
        <Link href={href} className="hover:bg-canvas">
          {head}
        </Link>
      ) : (
        head
      )}
      <div className="flex-1 px-8 py-7">{children}</div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-sm text-ink/60">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function StreakRow({ label, days }: { label: string; days: number }) {
  return (
    <div className="flex items-center gap-6 py-5 first:pt-0 last:pb-0">
      <Flame className={cx("size-11", days > 0 ? "text-brand" : "text-ink/30")} />
      <div>
        <p className="text-ink/70">{label}</p>
        <p className="text-3xl font-semibold">
          {days} {days === 1 ? "Day" : "Days"}
        </p>
      </div>
    </div>
  );
}

function EarningsBars({ months }: { months: { label: string; amount: number }[] }) {
  const max = Math.max(...months.map((m) => m.amount), 1);
  return (
    <div className="grid flex-1 grid-cols-6">
      {months.map((m, i) => (
        <div key={m.label} className="flex flex-col items-center border-l border-line last:border-r">
          <span className="h-6 text-sm font-medium text-brand">{i % 2 === 1 ? m.label : ""}</span>
          <div className="flex h-48 w-full items-end justify-center pb-1" title={`${m.label}: ${formatMon(m.amount)} MON`}>
            <div
              className="w-7 rounded-full bg-gradient-to-b from-[#C9D7E6] to-brand"
              style={{ height: `${Math.max(8, (m.amount / max) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function monthlyEarnings(ledger: LedgerEntry[]) {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    return { key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleString("en-US", { month: "short" }), amount: 0 };
  });
  for (const l of ledger) {
    if (l.kind !== "earning" || l.status !== "confirmed") continue;
    const d = new Date(l.createdAt.replace(" ", "T") + "Z");
    const m = months.find((x) => x.key === `${d.getFullYear()}-${d.getMonth()}`);
    if (m) m.amount += l.amount;
  }
  return months;
}

/** Consecutive days with at least one confirmed earning. */
function streaks(ledger: LedgerEntry[]) {
  const days = new Set(
    ledger
      .filter((l) => l.kind === "earning" && l.status !== "failed")
      .map((l) => new Date(l.createdAt.replace(" ", "T") + "Z").toDateString()),
  );
  const sorted = [...days].map((d) => new Date(d).getTime()).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev = 0;
  for (const t of sorted) {
    run = prev && Math.round((t - prev) / 86400000) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let current = 0;
  for (let d = today.getTime(); days.has(new Date(d).toDateString()); d -= 86400000) current++;
  if (current === 0 && days.has(new Date(today.getTime() - 86400000).toDateString())) {
    for (let d = today.getTime() - 86400000; days.has(new Date(d).toDateString()); d -= 86400000) current++;
  }
  return { current, best };
}
