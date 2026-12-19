import "server-only";
import { cookies } from "next/headers";
import crypto from "node:crypto";
import { getAddress, verifyMessage, type Hex } from "viem";
import { generateSiweNonce, parseSiweMessage, validateSiweMessage } from "viem/siwe";
import { db } from "./db";
import { publicClient } from "./chain";

export const SESSION_COOKIE = "ml_session";

export type User = {
  id: number;
  name: string;
  role: "worker" | "reviewer";
  wallet_address: string;
  payout_mode: "instant" | "threshold" | "manual";
  payout_threshold: number;
  created_at: string;
};

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const d = await db();
  const row = (await d
    .prepare(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > datetime('now')`,
    )
    .get(token)) as User | undefined;
  return row ?? null;
}

export async function requireUser(): Promise<User> {
  const u = await currentUser();
  if (!u) throw new HttpError(401, "Please sign in");
  return u;
}

export async function requireReviewer(): Promise<User> {
  const u = await requireUser();
  if (u.role !== "reviewer") throw new HttpError(403, "Reviewers only");
  return u;
}

const NONCE_TTL_MS = 10 * 60 * 1000;

/** Issue a one-time nonce for a Sign-In With Ethereum (EIP-4361) message. */
export async function createNonce(): Promise<string> {
  const d = await db();
  await d.prepare("DELETE FROM auth_nonces WHERE expires_at < ?").run(Date.now());
  const nonce = generateSiweNonce();
  await d.prepare("INSERT INTO auth_nonces (nonce, expires_at) VALUES (?, ?)").run(nonce, Date.now() + NONCE_TTL_MS);
  return nonce;
}

/** Addresses that sign in as reviewers (comma-separated REVIEWER_ADDRESSES). */
function isConfiguredReviewer(address: string): boolean {
  return (process.env.REVIEWER_ADDRESSES ?? "")
    .split(",")
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean)
    .includes(address.toLowerCase());
}

/**
 * Sign in with a wallet: check the EIP-4361 message (our domain, an unused nonce, not expired)
 * and its signature. The proven address is both the account and the payout wallet.
 * `demoReviewer` only has an effect outside production.
 */
export async function signInWithWallet(message: string, signature: Hex, domain: string, demoReviewer: boolean): Promise<User> {
  const fields = parseSiweMessage(message);
  if (!fields.address || !fields.nonce) throw new HttpError(400, "Invalid sign-in message");
  if (!validateSiweMessage({ message: fields, domain }))
    throw new HttpError(400, "The sign-in message is for another site or has expired");

  const d = await db();
  // Consume the nonce first so a signature can never be replayed.
  const used = await d.prepare("DELETE FROM auth_nonces WHERE nonce = ? AND expires_at >= ?").run(fields.nonce, Date.now());
  if (used.changes === 0) throw new HttpError(400, "This sign-in request expired. Please try again");

  const address = getAddress(fields.address);
  let valid = await verifyMessage({ address, message, signature }).catch(() => false);
  if (!valid) {
    // Smart-contract wallets (ERC-1271 / ERC-6492) need an RPC call to verify.
    valid = await publicClient.verifyMessage({ address, message, signature }).catch(() => false);
  }
  if (!valid) throw new HttpError(401, "The signature doesn't match this wallet");

  const reviewer = isConfiguredReviewer(address) || (demoReviewer && process.env.NODE_ENV !== "production");
  const existing = (await d.prepare("SELECT * FROM users WHERE wallet_address = ?").get(address)) as User | undefined;
  let user: User;
  if (existing) {
    if (reviewer && existing.role !== "reviewer") await d.prepare("UPDATE users SET role = 'reviewer' WHERE id = ?").run(existing.id);
    user = (await d.prepare("SELECT * FROM users WHERE id = ?").get(existing.id)) as User;
  } else {
    const name = `${address.slice(0, 6)}…${address.slice(-4)}`;
    const r = await d
      .prepare("INSERT INTO users (wallet_address, name, role) VALUES (?, ?, ?)")
      .run(address, name, reviewer ? "reviewer" : "worker");
    user = (await d.prepare("SELECT * FROM users WHERE id = ?").get(r.lastInsertRowid)) as User;
  }
  const token = crypto.randomBytes(32).toString("hex");
  await d.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+30 days'))").run(token, user.id);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return user;
}

export async function signOut() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await (await db()).prepare("DELETE FROM sessions WHERE token = ?").run(token);
  store.delete(SESSION_COOKIE);
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Wrap a route handler: turns HttpError / unexpected errors into JSON responses. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
      console.error(e);
      const detail = e instanceof Error ? e.message : String(e);
      const hint =
        process.env.VERCEL && !process.env.TURSO_DATABASE_URL
          ? " Add TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Vercel."
          : "";
      return Response.json({ error: detail ? `${detail}${hint}` : "Something went wrong" }, { status: 500 });
    }
  };
}