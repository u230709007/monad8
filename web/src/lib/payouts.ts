import "server-only";
import type { Address } from "viem";
import { db } from "./db";
import { chainConfigured, creditOnChain, vaultBalanceOf, withdrawForOnChain } from "./chain";
import type { User } from "./auth";
import { HttpError } from "./auth";
import { MIN_WITHDRAWAL, formatMon } from "./money";

export type LedgerRow = {
  id: number;
  user_id: number;
  kind: "earning" | "withdrawal";
  amount: number;
  submission_id: number | null;
  wallet_address: string;
  paid_out: number;
  trigger: string | null;
  status: "processing" | "confirmed" | "failed";
  tx_hash: string | null;
  error: string | null;
  created_at: string;
};

function errorText(e: unknown): string {
  const msg = e instanceof Error ? ((e as { shortMessage?: string }).shortMessage ?? e.message) : String(e);
  return msg.slice(0, 300);
}

/**
 * Pay an approved submission on-chain: the hourly rate times the billable time measured on the
 * server. Idempotent: one ledger row per submission, and the vault itself refuses a task id it
 * has already paid.
 */
export async function payForSubmission(submissionId: number): Promise<LedgerRow | null> {
  const d = await db();
  const row = (await d
    .prepare(
      `SELECT s.id, s.status, s.user_id, s.amount, u.wallet_address, u.payout_mode
       FROM submissions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`,
    )
    .get(submissionId)) as
    | { id: number; status: string; user_id: number; amount: number; wallet_address: string | null; payout_mode: string }
    | undefined;
  if (!row || row.status !== "approved" || row.amount <= 0) return null;
  if (!row.wallet_address) throw new HttpError(400, "Add a payout wallet first");

  let ledger = (await d.prepare("SELECT * FROM ledger WHERE submission_id = ?").get(submissionId)) as LedgerRow | undefined;
  if (ledger && ledger.status !== "failed") return ledger;

  const payNow = row.payout_mode === "instant";
  if (!ledger) {
    const r = await d
      .prepare(
        `INSERT INTO ledger (user_id, kind, amount, submission_id, wallet_address, paid_out, trigger)
         VALUES (?, 'earning', ?, ?, ?, ?, 'task')`,
      )
      .run(row.user_id, row.amount, submissionId, row.wallet_address, payNow ? 1 : 0);
    ledger = (await d.prepare("SELECT * FROM ledger WHERE id = ?").get(r.lastInsertRowid)) as LedgerRow;
  } else {
    await d.prepare("UPDATE ledger SET status = 'processing', error = NULL, wallet_address = ?, paid_out = ? WHERE id = ?").run(
      row.wallet_address,
      payNow ? 1 : 0,
      ledger.id,
    );
  }

  if (!chainConfigured()) {
    await d.prepare("UPDATE ledger SET status = 'failed', error = ? WHERE id = ?").run("Chain connection is not configured (.env.local)", ledger.id);
    return (await d.prepare("SELECT * FROM ledger WHERE id = ?").get(ledger.id)) as LedgerRow;
  }

  try {
    const hash = await creditOnChain(row.wallet_address as Address, BigInt(row.amount), submissionId, payNow);
    await d.prepare("UPDATE ledger SET status = 'confirmed', tx_hash = ? WHERE id = ?").run(hash, ledger.id);
  } catch (e) {
    const msg = errorText(e);
    const status = msg.includes("TaskAlreadyPaid") ? "confirmed" : "failed";
    await d.prepare("UPDATE ledger SET status = ?, error = ? WHERE id = ?").run(status, status === "failed" ? msg : null, ledger.id);
  }

  if (row.payout_mode === "threshold") {
    await maybeAutoWithdraw(row.user_id).catch((e) => console.error("auto-withdraw", e));
  }
  return (await d.prepare("SELECT * FROM ledger WHERE id = ?").get(ledger.id)) as LedgerRow;
}

async function maybeAutoWithdraw(userId: number) {
  const user = (await (await db()).prepare("SELECT * FROM users WHERE id = ?").get(userId)) as User;
  if (!user.wallet_address || user.payout_mode !== "threshold") return;
  const bal = await vaultBalanceOf(user.wallet_address as Address);
  if (bal >= BigInt(user.payout_threshold) && bal > 0n) {
    await withdraw(user, Number(bal), "auto");
  }
}

/** Send `amount` from the worker's vault balance to their wallet (relayer pays gas). */
export async function withdraw(user: User, amount: number, trigger: "manual" | "auto" | "wallet_change", wallet?: string) {
  const target = (wallet ?? user.wallet_address) as Address | null;
  if (!target) throw new HttpError(400, "Add a payout wallet first");
  if (!chainConfigured()) throw new HttpError(503, "Chain connection is not configured");
  if (!Number.isInteger(amount) || amount <= 0) throw new HttpError(400, "Invalid amount");
  if (trigger === "manual" && amount < MIN_WITHDRAWAL)
    throw new HttpError(400, `The minimum withdrawal is ${formatMon(MIN_WITHDRAWAL)} MON`);

  const bal = await vaultBalanceOf(target);
  if (BigInt(amount) > bal) throw new HttpError(400, `Your withdrawable balance is ${formatMon(bal)} MON`);

  const d = await db();
  const r = await d
    .prepare(`INSERT INTO ledger (user_id, kind, amount, wallet_address, trigger) VALUES (?, 'withdrawal', ?, ?, ?)`)
    .run(user.id, amount, target, trigger);
  try {
    const hash = await withdrawForOnChain(target, BigInt(amount));
    await d.prepare("UPDATE ledger SET status = 'confirmed', tx_hash = ? WHERE id = ?").run(hash, r.lastInsertRowid);
  } catch (e) {
    await d.prepare("UPDATE ledger SET status = 'failed', error = ? WHERE id = ?").run(errorText(e), r.lastInsertRowid);
    throw new HttpError(502, "The withdrawal failed on-chain: " + errorText(e));
  }
  return (await d.prepare("SELECT * FROM ledger WHERE id = ?").get(r.lastInsertRowid)) as LedgerRow;
}

/** Retry every failed earning of a user (or all users when userId is omitted). */
export async function retryFailedEarnings(userId?: number) {
  const rows = (await (await db())
    .prepare(
      `SELECT submission_id FROM ledger WHERE kind = 'earning' AND status = 'failed' ${userId ? "AND user_id = ?" : ""}`,
    )
    .all(...(userId ? [userId] : []))) as { submission_id: number }[];
  for (const r of rows) await payForSubmission(r.submission_id);
  return rows.length;
}