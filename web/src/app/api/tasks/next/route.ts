import { handle, HttpError } from "@/lib/auth";
import { requireVerifiedUser } from "@/lib/identity";
import { db } from "@/lib/db";
import { runningElsewhere, runningTimesheetId } from "@/lib/timesheet";

type ProjectRow = {
  id: number;
  slug: string;
  title: string;
  instructions: string;
  task_type: string;
  hourly_rate: number;
  max_minutes: number;
  review_mode: string;
  est_minutes: number;
};

export const GET = handle(async (req: Request) => {
  const user = await requireVerifiedUser();
  const slug = new URL(req.url).searchParams.get("project") ?? "";
  const d = await db();
  const project = (await d.prepare("SELECT * FROM projects WHERE slug = ? AND status = 'active'").get(slug)) as ProjectRow | undefined;
  if (!project) throw new HttpError(404, "Project not found");

  const task = (await d
    .prepare(
      `SELECT t.id, t.payload FROM tasks t WHERE t.project_id = ?
       AND NOT EXISTS (SELECT 1 FROM submissions s WHERE s.task_id = t.id AND s.user_id = ?)
       ORDER BY t.id LIMIT 1`,
    )
    .get(project.id, user.id)) as { id: number; payload: string } | undefined;
  const remaining = Number(
    (
      (await d
        .prepare(
          `SELECT COUNT(*) AS n FROM tasks t WHERE t.project_id = ?
         AND NOT EXISTS (SELECT 1 FROM submissions s WHERE s.task_id = t.id AND s.user_id = ?)`,
        )
        .get(project.id, user.id)) as { n: number }
    ).n,
  );

  let startedAt: number | null = null;
  if (task) {
    await d.prepare("INSERT OR IGNORE INTO task_sessions (user_id, task_id, started_at) VALUES (?, ?, ?)").run(user.id, task.id, Date.now());
    startedAt = Number(
      ((await d.prepare("SELECT started_at FROM task_sessions WHERE user_id = ? AND task_id = ?").get(user.id, task.id)) as { started_at: number })
        .started_at,
    );
  }

  return Response.json({
    project: {
      slug: project.slug,
      title: project.title,
      instructions: project.instructions,
      taskType: project.task_type,
      hourlyRate: project.hourly_rate,
      maxMinutes: project.max_minutes,
      reviewMode: project.review_mode,
      estMinutes: project.est_minutes,
    },
    task: task ? { id: task.id, payload: JSON.parse(task.payload), startedAt } : null,
    serverNow: Date.now(),
    remaining,
    timer: {
      running: (await runningTimesheetId(user.id, project.id)) !== null,
      elsewhere: (await runningElsewhere(user.id, project.id)) ?? null,
    },
  });
});