import { handle, requireReviewer } from "@/lib/auth";
import { retryFailedEarnings } from "@/lib/payouts";

export const POST = handle(async () => {
  await requireReviewer();
  const retried = await retryFailedEarnings();
  return Response.json({ retried });
});
