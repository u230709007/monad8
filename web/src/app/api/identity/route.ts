import { handle, HttpError, requireUser } from "@/lib/auth";
import { identityOf, identityRequired } from "@/lib/identity";
import { linkedAccountsOf } from "@/lib/oauth";
import { githubConfigured, orcidConfigured } from "@/lib/providers";

export const GET = handle(async () => {
  const user = await requireUser();
  return Response.json({
    identity: await identityOf(user.id),
    required: identityRequired(),
    providers: [...(orcidConfigured() ? ["orcid"] : []), ...(githubConfigured() ? ["github"] : [])],
    links: await linkedAccountsOf(user.id),
  });
});

export const POST = handle(async () => {
  throw new HttpError(404, "Connect ORCID to verify this account");
});
