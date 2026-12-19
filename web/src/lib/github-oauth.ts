import "server-only";
import { HttpError, type User } from "./auth";
import { appOrigin, consumeOAuthState, createOAuthState, linkAccount, linkedAccountsOf } from "./oauth";
import { githubConfigured } from "./providers";

export { githubConfigured };

function redirectUri(origin: string): string {
  return `${origin}/api/identity/github/callback`;
}

export async function startGithubLink(user: User, origin: string): Promise<string> {
  if (!githubConfigured()) throw new HttpError(404, "GitHub linking is not configured");
  if ((await linkedAccountsOf(user.id)).github) throw new HttpError(409, "This account already has a GitHub connection");
  const state = await createOAuthState(user, "github");
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", process.env.GITHUB_CLIENT_ID!);
  url.searchParams.set("redirect_uri", redirectUri(origin));
  url.searchParams.set("scope", "read:user");
  url.searchParams.set("state", state);
  url.searchParams.set("allow_signup", "false");
  return url.toString();
}

export async function finishGithubLink(user: User, req: Request): Promise<void> {
  if (!githubConfigured()) throw new HttpError(404, "GitHub linking is not configured");
  const params = new URL(req.url).searchParams;
  if (params.get("error")) throw new HttpError(400, "GitHub authorization was cancelled");
  const code = params.get("code") ?? "";
  const state = params.get("state") ?? "";
  if (!code) throw new HttpError(400, "Missing GitHub authorization code");
  await consumeOAuthState(user, "github", state);

  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.GITHUB_CLIENT_ID,
      client_secret: process.env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: redirectUri(appOrigin(req)),
    }),
  });
  const token = (await tokenRes.json().catch(() => ({}))) as { access_token?: string };
  if (!tokenRes.ok || !token.access_token) throw new HttpError(502, "GitHub could not confirm this account. Please try again.");

  const userRes = await fetch("https://api.github.com/user", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token.access_token}`,
      "User-Agent": "Monalyst",
    },
  });
  const profile = (await userRes.json().catch(() => ({}))) as { id?: number; login?: string; html_url?: string };
  if (!userRes.ok || !profile.id || !profile.login) throw new HttpError(502, "GitHub could not confirm this account. Please try again.");

  await linkAccount(user, "github", String(profile.id), profile.login, profile.html_url ?? `https://github.com/${profile.login}`);
}
