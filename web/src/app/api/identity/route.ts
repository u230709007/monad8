import { handle, requireUser } from "@/lib/auth";
import { demoProviderEnabled, identityOf, verifyDemo } from "@/lib/identity";
import { diditConfigured } from "@/lib/didit";

export const GET = handle(async () => {
  const user = await requireUser();
  return Response.json({
    identity: await identityOf(user.id),
    providers: [...(diditConfigured() ? ["didit"] : []), ...(demoProviderEnabled() ? ["demo"] : [])],
  });
});

/** Verify the person behind this account. Only the demo provider exists so far (local testing). */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const body = (await req.json().catch(() => ({}))) as { country?: string; documentNumber?: string };
  const identity = await verifyDemo(user, String(body.country ?? ""), String(body.documentNumber ?? ""));
  return Response.json({ identity });
});