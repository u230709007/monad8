import "server-only";
import crypto from "node:crypto";
import { db } from "./db";
import { HttpError, requireUser, type User } from "./auth";

/**
 * One account per person.
 *
 * A wallet signature proves who controls an address, not who the human is: anyone can create
 * unlimited wallets. So an account may only do paid work after a personhood check, and the
 * person id that check returns is stored (as an HMAC) under a UNIQUE constraint. The same person
 * signing in with a second wallet gets a fresh, unverified account that can never be verified.
 *
 * Providers: "didit" (lib/didit.ts, ID document + liveness) and "demo" (local testing only).
 * Both identify a person by ID document (issuing country + number), hashed the same way, so one
 * document can't back two accounts whichever provider verified it.
 */

export type Identity = { provider: string; verified_at: string };

function secret(): string {
  const s = process.env.IDENTITY_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("IDENTITY_SECRET is not set");
  return "dev-only-identity-secret";
}

function personHash(subject: string): string {
  return crypto.createHmac("sha256", secret()).update(`id-document:${subject}`).digest("hex");
}

/** The demo verifier is off once a real provider is configured, and always off in production unless forced. */
export function demoProviderEnabled(): boolean {
  if (process.env.IDENTITY_DEMO === "1") return true;
  const realProvider = Boolean(process.env.DIDIT_API_KEY && process.env.DIDIT_WORKFLOW_ID);
  return process.env.NODE_ENV !== "production" && !realProvider;
}

export async function identityOf(userId: number): Promise<Identity | null> {
  const row = (await (await db()).prepare("SELECT provider, verified_at FROM identities WHERE user_id = ?").get(userId)) as
    | Identity
    | undefined;
  return row ?? null;
}

/** Link a verified person to this account, refusing a person who already owns another account. */
export async function linkPerson(user: User, provider: string, subject: string): Promise<Identity> {
  const d = await db();
  if (await identityOf(user.id)) throw new HttpError(409, "This account is already verified");
  const hash = personHash(subject);
  const owner = (await d
    .prepare("SELECT u.wallet_address FROM identities i JOIN users u ON u.id = i.user_id WHERE i.person_hash = ?")
    .get(hash)) as { wallet_address: string } | undefined;
  if (owner) {
    const a = owner.wallet_address;
    throw new HttpError(
      409,
      `This person already has an account (wallet ${a.slice(0, 6)}…${a.slice(-4)}). Each person can only have one account: sign in with that wallet instead.`,
    );
  }
  await d.prepare("INSERT INTO identities (user_id, provider, person_hash) VALUES (?, ?, ?)").run(user.id, provider, hash);
  return (await identityOf(user.id))!;
}

/** Demo provider: a document number stands in for a real KYC result. Never enable in production. */
export async function verifyDemo(user: User, country: string, documentNumber: string): Promise<Identity> {
  if (!demoProviderEnabled()) throw new HttpError(404, "Demo verification is disabled");
  const c = country.trim().toUpperCase();
  const doc = documentNumber.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) throw new HttpError(400, "Pick a country");
  if (!/^[A-Z0-9]{5,20}$/.test(doc)) throw new HttpError(400, "Enter a valid document number (5-20 letters or digits)");
  return linkPerson(user, "demo", `${c}:${doc}`);
}

/** Paid work requires a verified person behind the account. */
export async function requireVerifiedUser(): Promise<User> {
  const user = await requireUser();
  if (!(await identityOf(user.id))) throw new HttpError(403, "Verify your identity to start tasking");
  return user;
}