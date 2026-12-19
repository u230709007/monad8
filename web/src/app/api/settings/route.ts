import { handle, HttpError, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseMon, UNIT } from "@/lib/money";
import { publicUser } from "@/lib/stats";

export const PUT = handle(async (req: Request) => {
  const user = await requireUser();
  const body = (await req.json().catch(() => ({}))) as {
    displayName?: string;
    payoutMode?: string;
    payoutThreshold?: string;
  };
  const d = db();

  // The payout wallet is the wallet the user signed in with, so it can't be changed here.
  if (body.displayName !== undefined) {
    const name = String(body.displayName).trim();
    if (name.length < 2 || name.length > 40) throw new HttpError(400, "Display name must be 2-40 characters");
    d.prepare("UPDATE users SET name = ? WHERE id = ?").run(name, user.id);
  }

  if (body.payoutMode !== undefined) {
    if (!["instant", "threshold", "manual"].includes(body.payoutMode)) throw new HttpError(400, "Invalid payout mode");
    d.prepare("UPDATE users SET payout_mode = ? WHERE id = ?").run(body.payoutMode, user.id);
  }

  if (body.payoutThreshold !== undefined) {
    const t = parseMon(String(body.payoutThreshold));
    if (t === null || t < UNIT) throw new HttpError(400, "The threshold must be at least 1 MON");
    d.prepare("UPDATE users SET payout_threshold = ? WHERE id = ?").run(t, user.id);
  }

  const updated = d.prepare("SELECT * FROM users WHERE id = ?").get(user.id) as typeof user;
  return Response.json({ user: publicUser(updated) });
});
