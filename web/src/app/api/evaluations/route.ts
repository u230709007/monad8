import { handle, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { summarizeConsensus } from "@/lib/consensus";
import { assessQuality } from "@/lib/quality";

export const GET = handle(async () => {
  const user = await requireUser();
  const d = await db();
  const own = (await d.prepare(
    `SELECT s.id, s.task_id AS taskId, s.answer, s.status, s.created_at AS createdAt,
            p.title AS project, t.payload
     FROM submissions s JOIN tasks t ON t.id = s.task_id JOIN projects p ON p.id = t.project_id
     WHERE s.user_id = ? AND p.task_type = 'compare' ORDER BY s.id DESC LIMIT 100`,
  ).all(user.id)) as {
    id: number; taskId: number; answer: string; status: string; createdAt: string; project: string; payload: string;
  }[];
  const votes = (await d.prepare(
    `SELECT task_id AS taskId, answer FROM submissions
     WHERE status = 'approved' AND task_id IN (
       SELECT task_id FROM submissions WHERE user_id = ?
     )`,
  ).all(user.id)) as { taskId: number; answer: string }[];
  const byTask = new Map<number, unknown[]>();
  for (const vote of votes) {
    const choices = byTask.get(vote.taskId) ?? [];
    choices.push(JSON.parse(vote.answer).choice);
    byTask.set(vote.taskId, choices);
  }
  const evaluations = own.map((row) => {
    const answer = JSON.parse(row.answer);
    const payload = JSON.parse(row.payload);
    return {
      id: row.id, taskId: row.taskId, project: row.project, status: row.status, createdAt: row.createdAt,
      prompt: String(payload.prompt ?? ""), choice: answer.choice, rationale: answer.rationale,
      criteria: answer.criteria ?? null, quality: assessQuality("compare", answer, payload),
      consensus: summarizeConsensus(byTask.get(row.taskId) ?? []),
    };
  });
  return Response.json({ evaluations });
});
