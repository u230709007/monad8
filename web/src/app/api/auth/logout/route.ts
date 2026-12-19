import { handle, signOut } from "@/lib/auth";

export const POST = handle(async () => {
  await signOut();
  return Response.json({ ok: true });
});
