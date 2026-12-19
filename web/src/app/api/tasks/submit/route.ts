import { handle, HttpError } from "@/lib/auth";
import { requireVerifiedUser } from "@/lib/identity";
import { db } from "@/lib/db";
import { payFor } from "@/lib/money";
import { assessQuality, autoReview, validateAnswer } from "@/lib/quality";
import { validComparisonCriteria } from "@/lib/comparison";
import { payForSubmission } from "@/lib/payouts";
import { runningTimesheetId } from "@/lib/timesheet";

export const POST = handle(async (req: Request) => {
  const user = await requireVerifiedUser();

  const body = (await req.json().catch(() => ({}))) as { taskId?: number; answer?: Record<string, unknown> };
  const taskId = Number(body.taskId);
  const answer = body.answer ?? {};

  const d = await db();
  const task = (await d
    .prepare(
      `SELECT t.id, t.payload, t.gold, t.project_id, p.task_type, p.review_mode, p.hourly_rate, p.max_minutes
       FROM tasks t JOIN projects p ON p.id = t.project_id WHERE t.id = ? AND p.status = 'active'`,
    )
    .get(taskId)) as
    | { id: number; payload: string; gold: string | null; project_id: number; task_type: string; review_mode: string; hourly_rate: number; max_minutes: number }
    | undefined;
  if (!task) throw new HttpError(404, "Task not found");

  const session = (await d.prepare("SELECT started_at FROM task_sessions WHERE user_id = ? AND task_id = ?").get(user.id, task.id)) as
    | { started_at: number }
    | undefined;
  if (!session) throw new HttpError(400, "Open the task before submitting it");
  const timeSpent = Math.max(0, Math.round((Date.now() - session.started_at) / 1000));
  const billed = Math.min(timeSpent, task.max_minutes * 60);
  const amount = payFor(task.hourly_rate, billed);

  try {
    if (task.task_type === "compare" && answer.criteria !== undefined && !validComparisonCriteria(answer.criteria))
      throw new Error("Complete all comparison criteria");
    validateAnswer(task.task_type, JSON.parse(task.payload), answer);
  } catch (e) {
    throw new HttpError(400, (e as Error).message);
  }

  const verdict = autoReview(task.review_mode, task.task_type, answer, task.gold ? JSON.parse(task.gold) : null, timeSpent, JSON.parse(task.payload));

  let submissionId: number;
  try {
    const r = await d
      .prepare(
        `INSERT INTO submissions (task_id, user_id, timesheet_id, answer, status, review_note, time_spent_s, billed_s, amount, reviewed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CASE WHEN ? != 'pending_review' THEN datetime('now') END)`,
      )
      .run(
        task.id,
        user.id,
        await runningTimesheetId(user.id, task.project_id),
        JSON.stringify(answer),
        verdict.status,
        verdict.note,
        timeSpent,
        billed,
        amount,
        verdict.status,
      );
    submissionId = Number(r.lastInsertRowid);
  } catch {
    throw new HttpError(409, "You already submitted this task");
  }

  const ledger = verdict.status === "approved" ? await payForSubmission(submissionId) : null;

  return Response.json({
    submissionId,
    status: verdict.status,
    note: verdict.note,
    quality: assessQuality(task.task_type, answer, JSON.parse(task.payload)),
    amount,
    timeSpent,
    billed,
    capped: timeSpent > billed,
    payment: ledger && {
      status: ledger.status,
      txHash: ledger.tx_hash,
      paidOut: Boolean(ledger.paid_out),
      error: ledger.error,
    },
  });
});
