import type { Hex } from "viem";
import { handle, HttpError, signInWithWallet } from "@/lib/auth";
import { identityOf, identityRequired } from "@/lib/identity";
import { publicUser } from "@/lib/stats";

export const POST = handle(async (req: Request) => {
  const body = (await req.json().catch(() => ({}))) as { message?: string; signature?: string; reviewer?: boolean };
  if (typeof body.message !== "string" || typeof body.signature !== "string" || !body.signature.startsWith("0x"))
    throw new HttpError(400, "Missing message or signature");
  // The message must name the host the user is actually on (phishing protection).
  const domain = new URL(req.url).host;
  const user = await signInWithWallet(body.message, body.signature as Hex, domain, Boolean(body.reviewer));
  return Response.json({
    user: publicUser(user),
    verified: !identityRequired() || Boolean(await identityOf(user.id)),
  });
});
