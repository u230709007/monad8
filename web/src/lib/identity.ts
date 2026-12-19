import "server-only";
import crypto from "node:crypto";
import { db } from "./db";
import { HttpError, requireUser, type User } from "./auth";
import { linkedAccountsOf } from "./oauth";
import { orcidConfigured } from "./providers";

/**
 * One account per person.
 *
 * A wallet signature proves who controls an address, not who the human is. Paid work therefore
 * requires a connected ORCID iD. The iD is stored as an HMAC under a UNIQUE constraint, so the
 * same researcher signing in with a second wallet cannot verify a second account. GitHub is an
 * optional extra link and does not replace ORCID.
 */

export type Identity = { provider: string; verified_at: string };

/**
 * ORCID is required once the ORCID app is configured. IDENTITY_REQUIRED=0 keeps the gate paused;
 * IDENTITY_REQUIRED=1 forces the gate on even before credentials are added.
 */
export function identityRequired(): boolean {
  if (process.env.IDENTITY_REQUIRED === "0") return false;
  if (process.env.IDENTITY_REQUIRED === "1") return true;
  return orcidConfigured();
}

function secret(): string {
  const s = process.env.IDENTITY_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("IDENTITY_SECRET is not set");
  return "dev-only-identity-secret";
}

function personHash(subject: string): string {
  return crypto.createHmac("sha256", secret()).update(`person:${subject}`).digest("hex");
}

/** The demo verifier is off once a real provider is configured, and always off in production unless forced. */
export function demoProviderEnabled(): boolean {
  if (process.env.IDENTITY_DEMO === "1") return true;
  const realProvider = Boolean(process.env.DIDIT_API_KEY && process.env.DIDIT_WORKFLOW_ID);
  return process.env.NODE_ENV !== "production" && !realProvider;
}

export async function identityOf(userId: number): Promise<Identity | null> {
  const orcid = (await linkedAccountsOf(userId)).orcid;
  if (!orcid) return null;
  return { provider: "orcid", verified_at: orcid.linked_at };
}

/** Link a verified person to this account, refusing a person who already owns another account. */
export async function linkPerson(user: User, provider: string, subject: string): Promise<Identity> {
  const d = await db();
  const already = (await d.prepare("SELECT provider FROM identities WHERE user_id = ?").get(user.id)) as
    | { provider: string }
    | undefined;
  if (already?.provider === "orcid" || (already && provider !== "orcid")) {
    throw new HttpError(409, "This account is already verified");
  }
  if (already) await d.prepare("DELETE FROM identities WHERE user_id = ?").run(user.id);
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
  return { provider, verified_at: new Date().toISOString().slice(0, 19).replace("T", " ") };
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

/** Paid work requires a verified ORCID iD, unless identity checks are paused. */
export async function requireVerifiedUser(): Promise<User> {
  const user = await requireUser();
  if (!identityRequired()) return user;
  const orcid = (await linkedAccountsOf(user.id)).orcid;
  if (!orcid) throw new HttpError(403, "Connect your ORCID iD to start tasking");
  return user;
}
