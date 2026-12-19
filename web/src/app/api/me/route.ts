import { handle, requireUser } from "@/lib/auth";
import { chainInfo, publicUser, summaryFor } from "@/lib/stats";
import { identityOf, identityRequired } from "@/lib/identity";
import { linkedAccountsOf } from "@/lib/oauth";

export const GET = handle(async () => {
  const user = await requireUser();
  return Response.json({
    user: publicUser(user),
    identity: await identityOf(user.id),
    identityRequired: identityRequired(),
    links: await linkedAccountsOf(user.id),
    summary: await summaryFor(user),
    chain: chainInfo,
  });
});
