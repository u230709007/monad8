import "server-only";
import { HttpError, type User } from "./auth";
import { identityOf, linkPerson } from "./identity";
import { appOrigin, consumeOAuthState, createOAuthState, linkAccount, linkedAccountsOf } from "./oauth";
import { orcidConfigured } from "./providers";

export { orcidConfigured };

function orcidHost(): string {
  return process.env.ORCID_SANDBOX === "1" ? "https://sandbox.orcid.org" : "https://orcid.org";
}

function redirectUri(origin: string): string {
  return `${origin}/api/identity/orcid/callback`;
}

export async function startOrcidLink(user: User, origin: string): Promise<string> {
  if (!orcidConfigured()) throw new HttpError(404, "ORCID verification is not configured");
  if ((await linkedAccountsOf(user.id)).orcid) throw new HttpError(409, "This account is already verified");
  const state = await createOAuthState(user, "orcid");
  const url = new URL(`${orcidHost()}/oauth/authorize`);
  url.searchParams.set("client_id", process.env.ORCID_CLIENT_ID!);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "/authenticate");
  url.searchParams.set("redirect_uri", redirectUri(origin));
  url.searchParams.set("state", state);
  return url.toString();
}

export async function finishOrcidLink(user: User, req: Request): Promise<void> {
  if (!orcidConfigured()) throw new HttpError(404, "ORCID verification is not configured");
  const params = new URL(req.url).searchParams;
  if (params.get("error")) throw new HttpError(400, "ORCID authorization was cancelled");
  const code = params.get("code") ?? "";
  const state = params.get("state") ?? "";
  if (!code) throw new HttpError(400, "Missing ORCID authorization code");
  await consumeOAuthState(user, "orcid", state);

  const body = new URLSearchParams({
    client_id: process.env.ORCID_CLIENT_ID!,
    client_secret: process.env.ORCID_CLIENT_SECRET!,
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri(appOrigin(req)),
  });
  const res = await fetch(`${orcidHost()}/oauth/token`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = (await res.json().catch(() => ({}))) as { orcid?: string; name?: string; error?: string };
  if (!res.ok || !data.orcid) throw new HttpError(502, "ORCID could not confirm this iD. Please try again.");
  const orcid = data.orcid.trim();
  if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(orcid)) throw new HttpError(502, "ORCID returned an invalid iD");

  await linkAccount(user, "orcid", orcid, data.name?.trim() || orcid, `https://orcid.org/${orcid}`);
  if (!(await identityOf(user.id))) throw new HttpError(500, "ORCID was linked but verification did not complete");
  await linkPerson(user, "orcid", `orcid:${orcid}`).catch(async (e) => {
    if (!(e instanceof HttpError) || e.status !== 409) throw e;
    const current = await identityOf(user.id);
    if (!current) throw e;
  });
}
