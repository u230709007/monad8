import { handle, requireUser } from "@/lib/auth";
import { startGithubLink } from "@/lib/github-oauth";
import { appOrigin } from "@/lib/oauth";

/** Start optional GitHub OAuth; the client redirects to the returned URL. */
export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const url = await startGithubLink(user, appOrigin(req));
  return Response.json({ url });
});
