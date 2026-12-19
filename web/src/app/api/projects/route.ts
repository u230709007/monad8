import { handle, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

export const GET = handle(async () => {
  const user = await requireUser();
  const projects = await (await db())
    .prepare(
      `SELECT p.id, p.slug, p.title, p.summary, p.task_type AS taskType, p.hourly_rate AS hourlyRate, p.max_minutes AS maxMinutes,
              p.review_mode AS reviewMode, p.est_minutes AS estMinutes,
              (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS totalTasks,
              (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id
                 AND NOT EXISTS (SELECT 1 FROM submissions s WHERE s.task_id = t.id AND s.user_id = ?)) AS remaining,
              (SELECT COUNT(*) FROM submissions s JOIN tasks t ON t.id = s.task_id
                 WHERE t.project_id = p.id AND s.user_id = ? AND s.status = 'approved') AS approved
       FROM projects p WHERE p.status = 'active' ORDER BY p.id`,
    )
    .all(user.id, user.id);
  return Response.json({ projects });
});