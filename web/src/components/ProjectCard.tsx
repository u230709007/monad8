"use client";
import Link from "next/link";
import { ArrowRight, Clock, Timer, UserCheck, Zap } from "lucide-react";
import type { Project } from "@/lib/client";
import { formatMon } from "@/lib/money";
import { Badge, Card, cx } from "./ui";

export const taskTypeLabel: Record<string, string> = {
  compare: "Response comparison",
  classify: "Labeling",
  rate: "Rating",
};

export function ProjectCard({ p, featured }: { p: Project; featured?: boolean }) {
  const done = p.totalTasks - p.remaining;
  const pct = p.totalTasks ? Math.round((done / p.totalTasks) * 100) : 0;
  const empty = p.remaining === 0;
  return (
    <Card className={cx("flex flex-col p-5", featured && "p-6")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{taskTypeLabel[p.taskType]}</Badge>
            {p.reviewMode === "auto" ? (
              <Badge tone="green">
                <Zap className="size-3" /> Instant pay
              </Badge>
            ) : (
              <Badge tone="amber">
                <UserCheck className="size-3" /> Paid after review
              </Badge>
            )}
          </div>
          <h3 className={cx("mt-3 font-semibold tracking-tight", featured ? "text-xl" : "text-base")}>{p.title}</h3>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold text-money tabular-nums">
            {formatMon(p.hourlyRate)} MON
            <span className="text-sm font-medium">/hr</span>
          </p>
          <p className="text-xs text-muted">MON on Monad</p>
        </div>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-muted">{p.summary}</p>

      <div className="mt-5">
        <div className="flex justify-between text-xs text-muted">
          <span>
            {done}/{p.totalTasks} tasks
          </span>
          <span className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3" /> ~{p.estMinutes} min/task
            </span>
            <span className="inline-flex items-center gap-1">
              <Timer className="size-3" /> {p.maxMinutes} min billable cap
            </span>
          </span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-canvas">
          <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between pt-1">
        <span className="text-xs text-muted">{p.remaining} tasks left</span>
        {empty ? (
          <span className="text-sm text-muted">Completed</span>
        ) : (
          <Link
            href={`/timesheet/${p.slug}`}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-white hover:bg-ink/85"
          >
            {done > 0 ? "Continue tasking" : "Start tasking"} <ArrowRight className="size-4" />
          </Link>
        )}
      </div>
    </Card>
  );
}
