import { handle, HttpError, requireReviewer } from "@/lib/auth";
import { db } from "@/lib/db";
import { payForSubmission } from "@/lib/payouts";
import { chainConfigured, vaultStats } from "@/lib/chain";
import { assessQuality } from "@/lib/quality";

export const GET = handle(async () => {
  await requireReviewer();
  const d = await db();
  const queue = ((await d
    .prepare(
      `SELECT s.id, s.answer, s.created_at AS createdAt, s.time_spent_s AS timeSpent,
                u.name AS worker, p.title AS project, p.task_type AS taskType, s.amount, s.billed_s AS billed, p.hourly_rate AS hourlyRate, t.payload
         FROM submissions s JOIN users u ON u.id = s.user_id JOIN tasks t ON t.id = s.task_id
         JOIN projects p ON p.id = t.project_id
         WHERE s.status = 'pending_review' ORDER BY s.id LIMIT 50`,
    )
    .all()) as { answer: string; payload: string; taskType: string }[]).map((r) => {
      const answer = JSON.parse(r.answer);
      const payload = JSON.parse(r.payload);
      return { ...r, answer, payload, quality: assessQuality(r.taskType, answer, payload) };
    });

  const failed = await d
    .prepare(
      `SELECT l.id, l.amount, l.error, l.created_at AS createdAt, u.name AS worker
       FROM ledger l JOIN users u ON u.id = l.user_id WHERE l.status = 'failed' AND l.kind = 'earning' ORDER BY l.id DESC LIMIT 50`,
    )
    .all();

  let vault = null;
  if (chainConfigured()) {
    try {
      const s = await vaultStats();
      vault = { available: Number(s.available), liabilities: Number(s.liabilities), paused: s.paused };
    } catch {
      vault = null;
    }
  }
  return Response.json({ queue, failed, vault });
});

export const POST = handle(async (req: Request) => {
  const reviewer = await requireReviewer();
  const body = (await req.json().catch(() => ({}))) as { submissionId?: number; decision?: string; note?: string };
  const id = Number(body.submissionId);
  if (body.decision !== "approve" && body.decision !== "reject") throw new HttpError(400, "Invalid decision");
  const note = String(body.note ?? "").trim().slice(0, 500) || null;
  if (body.decision === "reject" && !note) throw new HttpError(400, "Add a short reason when rejecting");

  const r = await (await db())
    .prepare(
      `UPDATE submissions SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = datetime('now')
       WHERE id = ? AND status = 'pending_review'`,
    )
    .run(body.decision === "approve" ? "approved" : "rejected", note, reviewer.id, id);
  if (r.changes === 0) throw new HttpError(409, "This submission was already reviewed");

  const ledger = body.decision === "approve" ? await payForSubmission(id) : null;
  return Response.json({ ok: true, payment: ledger && { status: ledger.status, txHash: ledger.tx_hash, error: ledger.error } });
});
