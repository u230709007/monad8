import { createNonce, handle } from "@/lib/auth";
import { chain } from "@/lib/chain";

/** A fresh one-time nonce for the Sign-In With Ethereum message. */
export const GET = handle(async () => {
  return Response.json({ nonce: await createNonce(), chainId: chain.id }, { headers: { "cache-control": "no-store" } });
});
