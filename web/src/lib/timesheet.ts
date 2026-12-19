import "server-only";
import crypto from "node:crypto";
import { db } from "./db";
import { HttpError } from "./auth";

/** Most a worker can track per day, across all projects. */
export const DAILY_LIMIT_S = 8 * 3600;

export type TimesheetRow = {
  id: number;
  code: string;
  user_id: number;
  project_id: number;
  title: string;
  active_s: number;
  running_since: number | null;
  started_at: number;
  ended_at: number | null;
};

export function activeSeconds(t: TimesheetRow, now = Date.now()): number {
  return t.active_s + (t.running_since ? Math.max(0, Math.floor((now - t.running_since) / 1000)) : 0);
}

/** The worker's open (not ended) session on a project, if any. */
export async function openTimesheet(userId: number, projectId: number): Promise<TimesheetRow | undefined> {
  return (await (await db())
    .prepare("SELECT * FROM timesheets WHERE user_id = ? AND project_id = ? AND ended_at IS NULL ORDER BY id DESC LIMIT 1")
    .get(userId, projectId)) as TimesheetRow | undefined;
}

/** The session a submission belongs to: the worker's running timer on that project. */
export async function runningTimesheetId(userId: number, projectId: number): Promise<number | null> {
  const t = await openTimesheet(userId, projectId);
  return t && t.running_since ? t.id : null;
}

/** The project whose timer is running for this worker, other than `projectId`, if any. */
export async function runningElsewhere(userId: number, projectId: number): Promise<{ slug: string; title: string } | undefined> {
  return (await (await db())
    .prepare(
      `SELECT p.slug, p.title FROM timesheets ts JOIN projects p ON p.id = ts.project_id
       WHERE ts.user_id = ? AND ts.running_since IS NOT NULL AND ts.project_id != ? LIMIT 1`,
    )
    .get(userId, projectId)) as { slug: string; title: string } | undefined;
}

/** Seconds tracked today (UTC day) across every project. */
export async function trackedToday(userId: number, now = Date.now()): Promise<number> {
  const dayStart = new Date(now);
  dayStart.setUTCHours(0, 0, 0, 0);
  const rows = (await (await db())
    .prepare("SELECT * FROM timesheets WHERE user_id = ? AND (ended_at IS NULL OR ended_at >= ?)")
    .all(userId, dayStart.getTime())) as TimesheetRow[];
  return rows.reduce((sum, t) => sum + Math.min(activeSeconds(t, now), Math.floor((now - dayStart.getTime()) / 1000)), 0);
}

async function sessionTitle(projectTitle: string, userId: number, projectId: number, now: number) {
  const day = new Date(now).toISOString().slice(0, 10);
  const n = Number(
    (
      (await (await db())
        .prepare("SELECT COUNT(*) AS n FROM timesheets WHERE user_id = ? AND project_id = ? AND started_at >= ?")
        .get(userId, projectId, new Date(day + "T00:00:00Z").getTime())) as { n: number }
    ).n,
  );
  return `${projectTitle} - ${day} - Session #${n + 1}`;
}

export async function startTimer(userId: number, project: { id: number; title: string }, title?: string): Promise<TimesheetRow> {
  const d = await db();
  const now = Date.now();
  if ((await trackedToday(userId, now)) >= DAILY_LIMIT_S) throw new HttpError(429, "You've reached today's tracking limit");
  const other = await runningElsewhere(userId, project.id);
  if (other) throw new HttpError(409, `Your timer is running on "${other.title}". Pause it there first.`);
  let t = await openTimesheet(userId, project.id);
  if (!t) {
    const r = await d
      .prepare("INSERT INTO timesheets (code, user_id, project_id, title, running_since, started_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(
        crypto.randomBytes(12).toString("hex"),
        userId,
        project.id,
        title?.trim() || (await sessionTitle(project.title, userId, project.id, now)),
        now,
        now,
      );
    return (await d.prepare("SELECT * FROM timesheets WHERE id = ?").get(r.lastInsertRowid)) as TimesheetRow;
  }
  if (!t.running_since) {
    await d.prepare("UPDATE timesheets SET running_since = ? WHERE id = ?").run(now, t.id);
    t = { ...t, running_since: now };
  }
  return t;
}

async function pause(t: TimesheetRow, now: number) {
  if (!t.running_since) return;
  const d = await db();
  await d.prepare("UPDATE timesheets SET active_s = ?, running_since = NULL WHERE id = ?").run(activeSeconds(t, now), t.id);
}

export async function pauseTimer(userId: number, projectId: number) {
  const t = await openTimesheet(userId, projectId);
  if (t) await pause(t, Date.now());
}

export async function endSession(userId: number, projectId: number) {
  const t = await openTimesheet(userId, projectId);
  if (!t) throw new HttpError(400, "No open session");
  const now = Date.now();
  await pause(t, now);
  await (await db()).prepare("UPDATE timesheets SET ended_at = ? WHERE id = ?").run(now, t.id);
}

export async function renameSession(userId: number, projectId: number, title: string) {
  const clean = title.trim().slice(0, 120);
  if (!clean) throw new HttpError(400, "Session title can't be empty");
  const t = await openTimesheet(userId, projectId);
  if (!t) throw new HttpError(400, "Start the timer first");
  await (await db()).prepare("UPDATE timesheets SET title = ? WHERE id = ?").run(clean, t.id);
}