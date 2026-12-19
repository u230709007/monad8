import "server-only";
import crypto from "node:crypto";
import { db } from "./db";
import { HttpError, type User } from "./auth";

const STATE_TTL_MS = 10 * 60 * 1000;

export type LinkedAccount = {
  provider: "orcid" | "github";
  subject: string;
  display_name: string | null;
  profile_url: string | null;
  linked_at: string;
};

export function appOrigin(req: Request): string {
  return new URL(req.url).origin;
}

export async function createOAuthState(user: User, provider: "orcid" | "github"): Promise<string> {
  const d = await db();
  await d.prepare("DELETE FROM oauth_states WHERE expires_at < ?").run(Date.now());
  const state = crypto.randomBytes(24).toString("hex");
  await d
    .prepare("INSERT INTO oauth_states (state, user_id, provider, expires_at) VALUES (?, ?, ?, ?)")
    .run(state, user.id, provider, Date.now() + STATE_TTL_MS);
  return state;
}

export async function consumeOAuthState(user: User, provider: "orcid" | "github", state: string): Promise<void> {
  if (!/^[0-9a-f]{48}$/.test(state)) throw new HttpError(400, "Invalid verification state");
  const d = await db();
  const row = (await d
    .prepare("SELECT state FROM oauth_states WHERE state = ? AND user_id = ? AND provider = ? AND expires_at >= ?")
    .get(state, user.id, provider, Date.now())) as { state: string } | undefined;
  if (!row) throw new HttpError(400, "This verification request expired. Please try again.");
  await d.prepare("DELETE FROM oauth_states WHERE state = ?").run(state);
}

export async function linkedAccountsOf(userId: number): Promise<{ orcid: LinkedAccount | null; github: LinkedAccount | null }> {
  const rows = (await (await db())
    .prepare("SELECT provider, subject, display_name, profile_url, linked_at FROM linked_accounts WHERE user_id = ?")
    .all(userId)) as LinkedAccount[];
  return {
    orcid: rows.find((r) => r.provider === "orcid") ?? null,
    github: rows.find((r) => r.provider === "github") ?? null,
  };
}

export async function linkAccount(
  user: User,
  provider: "orcid" | "github",
  subject: string,
  displayName: string | null,
  profileUrl: string | null,
): Promise<LinkedAccount> {
  const d = await db();
  const existing = (await d
    .prepare("SELECT subject FROM linked_accounts WHERE user_id = ? AND provider = ?")
    .get(user.id, provider)) as { subject: string } | undefined;
  if (existing) {
    if (existing.subject === subject) return (await linkedAccountsOf(user.id))[provider]!;
    throw new HttpError(409, `This account already has a ${provider === "orcid" ? "ORCID" : "GitHub"} connection`);
  }
  const owner = (await d
    .prepare("SELECT u.wallet_address FROM linked_accounts a JOIN users u ON u.id = a.user_id WHERE a.provider = ? AND a.subject = ?")
    .get(provider, subject)) as { wallet_address: string } | undefined;
  if (owner) {
    const a = owner.wallet_address;
    const label = provider === "orcid" ? "ORCID iD" : "GitHub account";
    throw new HttpError(
      409,
      `This ${label} is already linked to another account (wallet ${a.slice(0, 6)}…${a.slice(-4)}). Sign in with that wallet instead.`,
    );
  }
  await d
    .prepare("INSERT INTO linked_accounts (user_id, provider, subject, display_name, profile_url) VALUES (?, ?, ?, ?, ?)")
    .run(user.id, provider, subject, displayName, profileUrl);
  return (await linkedAccountsOf(user.id))[provider]!;
}
