import { handle, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { retryFailedEarnings } from "@/lib/payouts";
import { chainInfo, publicUser, summaryFor } from "@/lib/stats";

/** Retry the signed-in worker's failed payouts. */
export const POST = handle(async () => {
  const user = await requireUser();
  const retried = await retryFailedEarnings(user.id);
  return Response.json({ retried });
});

export const GET = handle(async () => {
  const user = await requireUser();
  const d = await db();
  const ledger = await d
    .prepare(
      `SELECT l.id, l.kind, l.amount, l.status, l.tx_hash AS txHash, l.error, l.paid_out AS paidOut,
              l.trigger, l.wallet_address AS wallet, l.created_at AS createdAt, p.title AS project, s.billed_s AS billed
       FROM ledger l
       LEFT JOIN submissions s ON s.id = l.submission_id
       LEFT JOIN tasks t ON t.id = s.task_id
       LEFT JOIN projects p ON p.id = t.project_id
       WHERE l.user_id = ? ORDER BY l.id DESC LIMIT 100`,
    )
    .all(user.id);
  const submissions = await d
    .prepare(
      `SELECT s.id, s.status, s.review_note AS note, s.created_at AS createdAt, p.title AS project, s.amount, s.billed_s AS billed
       FROM submissions s JOIN tasks t ON t.id = s.task_id JOIN projects p ON p.id = t.project_id
       WHERE s.user_id = ? ORDER BY s.id DESC LIMIT 100`,
    )
    .all(user.id);
  return Response.json({ user: publicUser(user), summary: await summaryFor(user), ledger, submissions, chain: chainInfo });
});