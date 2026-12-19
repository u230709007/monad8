import "server-only";
import type { Address } from "viem";
import { db } from "./db";
import type { User } from "./auth";
import { chainConfigured, chainInfo, vaultBalanceOf } from "./chain";

export type Summary = {
  withdrawable: number; // on-chain vault balance
  payable: number; // MON this platform can still send
  pendingReview: number; // waiting for a reviewer
  processing: number; // being written on-chain
  sentToWallet: number; // instant payouts + withdrawals
  lifetime: number; // all confirmed earnings
  today: number;
  week: number;
  hoursWeek: number; // billable hours in the last 7 days
  tasksDone: number;
  approvalRate: number | null;
  chainOk: boolean;
  chainError: string | null;
};

export async function summaryFor(user: User): Promise<Summary> {
  const d = await db();
  const one = async (sql: string, ...args: (string | number)[]) =>
    Number(((await d.prepare(sql).get(...args)) as { v: number | null }).v ?? 0);

  const pendingReview = await one(`SELECT SUM(amount) AS v FROM submissions WHERE user_id = ? AND status = 'pending_review'`, user.id);
  const processing = await one(`SELECT SUM(amount) AS v FROM ledger WHERE user_id = ? AND kind = 'earning' AND status = 'processing'`, user.id);
  const lifetime = await one(`SELECT SUM(amount) AS v FROM ledger WHERE user_id = ? AND kind = 'earning' AND status = 'confirmed'`, user.id);
  const unpaid = await one(
    `SELECT SUM(amount) AS v FROM ledger WHERE user_id = ? AND kind = 'earning' AND status = 'confirmed' AND paid_out = 0`,
    user.id,
  );
  const sentToWallet =
    (await one(`SELECT SUM(amount) AS v FROM ledger WHERE user_id = ? AND kind = 'earning' AND status = 'confirmed' AND paid_out = 1`, user.id)) +
    (await one(`SELECT SUM(amount) AS v FROM ledger WHERE user_id = ? AND kind = 'withdrawal' AND status = 'confirmed'`, user.id));
  const today = await one(
    `SELECT SUM(amount) AS v FROM ledger WHERE user_id = ? AND kind = 'earning' AND status = 'confirmed' AND date(created_at) = date('now')`,
    user.id,
  );
  const week = await one(
    `SELECT SUM(amount) AS v FROM ledger WHERE user_id = ? AND kind = 'earning' AND status = 'confirmed' AND created_at >= datetime('now', '-7 days')`,
    user.id,
  );
  const secondsWeek = await one(
    `SELECT SUM(billed_s) AS v FROM submissions WHERE user_id = ? AND status != 'rejected' AND created_at >= datetime('now', '-7 days')`,
    user.id,
  );
  const tasksDone = await one(`SELECT COUNT(*) AS v FROM submissions WHERE user_id = ?`, user.id);
  const reviewed = await one(`SELECT COUNT(*) AS v FROM submissions WHERE user_id = ? AND status != 'pending_review'`, user.id);
  const approved = await one(`SELECT COUNT(*) AS v FROM submissions WHERE user_id = ? AND status = 'approved'`, user.id);

  let withdrawable = 0;
  let chainError: string | null = null;
  const chainOk = chainConfigured();
  if (!chainOk) chainError = "Chain connection is not configured";
  else {
    try {
      withdrawable = Number(await vaultBalanceOf(user.wallet_address as Address));
    } catch {
      chainError = "Can't reach the Monad RPC";
    }
  }

  return {
    withdrawable,
    payable: chainError ? unpaid : withdrawable,
    pendingReview,
    processing,
    sentToWallet,
    lifetime,
    today,
    week,
    hoursWeek: secondsWeek / 3600,
    tasksDone,
    approvalRate: reviewed > 0 ? approved / reviewed : null,
    chainOk,
    chainError,
  };
}

export function publicUser(u: User) {
  return {
    id: u.id,
    name: u.name,
    role: u.role,
    walletAddress: u.wallet_address,
    payoutMode: u.payout_mode,
    payoutThreshold: u.payout_threshold,
    createdAt: u.created_at,
  };
}

export { chainInfo };