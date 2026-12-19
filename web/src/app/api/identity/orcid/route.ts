import { handle, requireUser } from "@/lib/auth";
import { startOrcidLink } from "@/lib/orcid";
import { appOrigin } from "@/lib/oauth";

/** Start ORCID OAuth; the client redirects to the returned URL. */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const url = await startOrcidLink(user, appOrigin(req));
  return Response.json({ url });
});
