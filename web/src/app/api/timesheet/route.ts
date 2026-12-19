import { handle, HttpError, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { requireVerifiedUser } from "@/lib/identity";
import {
  DAILY_LIMIT_S,
  activeSeconds,
  endSession,
  openTimesheet,
  pauseTimer,
  renameSession,
  startTimer,
  trackedToday,
  type TimesheetRow,
} from "@/lib/timesheet";

type ProjectRow = { id: number; slug: string; title: string; summary: string; hourly_rate: number; review_mode: string };

async function projectBySlug(slug: string): Promise<ProjectRow> {
  const p = (await (await db())
    .prepare("SELECT id, slug, title, summary, hourly_rate, review_mode FROM projects WHERE slug = ? AND status = 'active'")
    .get(slug)) as ProjectRow | undefined;
  if (!p) throw new HttpError(404, "Project not found");
  return p;
}

async function state(userId: number, project: ProjectRow) {
  const d = await db();
  const now = Date.now();
  let today = await trackedToday(userId, now);
  let current = await openTimesheet(userId, project.id);
  if (current?.running_since && today >= DAILY_LIMIT_S) {
    await pauseTimer(userId, project.id);
    current = await openTimesheet(userId, project.id);
    today = await trackedToday(userId, now);
  }

  const rows = (await d
    .prepare(
      `SELECT ts.*,
         (SELECT COUNT(*) FROM submissions s WHERE s.timesheet_id = ts.id) AS tasks,
         (SELECT COALESCE(SUM(s.amount), 0) FROM submissions s WHERE s.timesheet_id = ts.id AND s.status = 'approved') AS earned,
         (SELECT COALESCE(SUM(s.amount), 0) FROM submissions s WHERE s.timesheet_id = ts.id AND s.status = 'pending_review') AS pending
       FROM timesheets ts WHERE ts.user_id = ? AND ts.project_id = ? ORDER BY ts.id DESC LIMIT 50`,
    )
    .all(userId, project.id)) as (TimesheetRow & { tasks: number; earned: number; pending: number })[];

  const sessions = rows.map((t) => ({
    id: t.id,
    code: t.code,
    title: t.title,
    startedAt: t.started_at,
    endedAt: t.ended_at,
    seconds: activeSeconds(t, now),
    running: Boolean(t.running_since),
    tasks: Number(t.tasks),
    earned: Number(t.earned),
    pending: Number(t.pending),
  }));

  return {
    project: {
      slug: project.slug,
      title: project.title,
      summary: project.summary,
      hourlyRate: project.hourly_rate,
      reviewMode: project.review_mode,
    },
    current: current ? (sessions.find((s) => s.id === current!.id) ?? null) : null,
    sessions,
    dailyLimit: { used: today, limit: DAILY_LIMIT_S },
    serverNow: now,
  };
}

export const GET = handle(async (req: Request) => {
  const user = await requireUser();
  const project = await projectBySlug(new URL(req.url).searchParams.get("project") ?? "");
  return Response.json(await state(user.id, project));
});

export const POST = handle(async (req: Request) => {
  const user = await requireVerifiedUser();
  const body = (await req.json().catch(() => ({}))) as { project?: string; action?: string; title?: string };
  const project = await projectBySlug(body.project ?? "");
  switch (body.action) {
    case "start":
      await startTimer(user.id, project, body.title);
      break;
    case "pause":
      await pauseTimer(user.id, project.id);
      break;
    case "end":
      await endSession(user.id, project.id);
      break;
    case "rename":
      await renameSession(user.id, project.id, body.title ?? "");
      break;
    default:
      throw new HttpError(400, "Unknown action");
  }
  return Response.json(await state(user.id, project));
});