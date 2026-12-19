import { handle, HttpError, requireUser } from "@/lib/auth";
import { parseMon } from "@/lib/money";
import { withdraw } from "@/lib/payouts";

export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const body = (await req.json().catch(() => ({}))) as { amount?: string };
  const amount = parseMon(String(body.amount ?? ""));
  if (amount === null || amount <= 0) throw new HttpError(400, "Enter a valid amount");
  const row = await withdraw(user, amount, "manual");
  return Response.json({ ok: true, txHash: row.tx_hash, amount: row.amount });
});
