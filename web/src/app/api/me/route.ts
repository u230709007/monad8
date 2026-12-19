import { handle, requireUser } from "@/lib/auth";
import { chainInfo, publicUser, summaryFor } from "@/lib/stats";
import { identityOf } from "@/lib/identity";

export const GET = handle(async () => {
  const user = await requireUser();
  return Response.json({
    user: publicUser(user),
    identity: await identityOf(user.id),
    summary: await summaryFor(user),
    chain: chainInfo,
  });
});
