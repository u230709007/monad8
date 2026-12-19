import { handle, HttpError, requireUser } from "@/lib/auth";
import { completeDiditSession, startDiditSession } from "@/lib/didit";
import { identityRequired } from "@/lib/identity";

/** Start a hosted Didit verification; the client redirects to the returned URL. */
export const POST = handle(async (req: Request) => {
  if (!identityRequired()) throw new HttpError(404, "Identity verification is paused");
  const user = await requireUser();
  const url = await startDiditSession(user, new URL(req.url).origin);
  return Response.json({ url });
});

/** Check the result of a session the user just came back from. */
export const GET = handle(async (req: Request) => {
  if (!identityRequired()) throw new HttpError(404, "Identity verification is paused");
  const user = await requireUser();
  const sessionId = new URL(req.url).searchParams.get("session") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) throw new HttpError(400, "Invalid verification session");
  return Response.json(await completeDiditSession(user, sessionId));
});
