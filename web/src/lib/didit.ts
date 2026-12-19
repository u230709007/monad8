import "server-only";
import { db } from "./db";
import { HttpError, type User } from "./auth";
import { identityOf, linkPerson, type Identity } from "./identity";

/**
 * Didit identity verification (ID document + liveness + face match).
 *
 * Flow: we create a hosted session for the user and redirect them to it; Didit sends them back
 * to /verify?verificationSessionId=…, and we fetch the decision server-side (never trusting the
 * query string's status). An approved session yields the document's issuing country + number,
 * which becomes the person id that enforces one account per person.
 */

const BASE = "https://verification.didit.me/v3";

export function diditConfigured(): boolean {
  return Boolean(process.env.DIDIT_API_KEY && process.env.DIDIT_WORKFLOW_ID);
}

function ensureTable() {
  // Created here as well as lazily: a long-lived DB connection never re-runs the schema.
  db().exec(`CREATE TABLE IF NOT EXISTS identity_sessions (
    session_id  TEXT PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status      TEXT NOT NULL,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
}

async function didit<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: init?.method ?? "GET",
    headers: { "x-api-key": process.env.DIDIT_API_KEY!, "content-type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`Didit ${init?.method ?? "GET"} ${path} -> ${res.status}: ${text.slice(0, 300)}`);
    throw new HttpError(502, "The identity provider is unavailable. Please try again in a minute.");
  }
  return JSON.parse(text) as T;
}

/** Start (or resume) a hosted verification session and return the URL to send the user to. */
export async function startDiditSession(user: User, origin: string): Promise<string> {
  if (!diditConfigured()) throw new HttpError(404, "Identity verification is not configured");
  if (identityOf(user.id)) throw new HttpError(409, "This account is already verified");
  ensureTable();
  const body: Record<string, unknown> = {
    workflow_id: process.env.DIDIT_WORKFLOW_ID,
    // Didit returns the same unfinished session for the same vendor_data, and groups a user's
    // sessions by it. Our account id, never the wallet or any personal data.
    vendor_data: `monalyst-user-${user.id}`,
    callback: `${origin}/verify`,
  };
  if (process.env.DIDIT_SANDBOX_SCENARIO) body.sandbox_scenario = process.env.DIDIT_SANDBOX_SCENARIO;
  const s = await didit<{ session_id: string; url: string; status: string }>("/session/", { method: "POST", body });
  db()
    .prepare("INSERT INTO identity_sessions (session_id, user_id, status) VALUES (?, ?, ?) ON CONFLICT(session_id) DO UPDATE SET status = excluded.status")
    .run(s.session_id, user.id, s.status);
  return s.url;
}

type IdDoc = { status?: string; document_number?: string | null; personal_number?: string | null; issuing_state?: string | null };
type Decision = { status: string; vendor_data?: string; id_verifications?: IdDoc[] | null };

export type DiditResult =
  | { state: "approved"; identity: Identity }
  | { state: "pending" | "in_review" | "declined"; message: string };

/** Fetch the decision for a session the user came back from, and link the person if approved. */
export async function completeDiditSession(user: User, sessionId: string): Promise<DiditResult> {
  if (!diditConfigured()) throw new HttpError(404, "Identity verification is not configured");
  const existing = identityOf(user.id);
  if (existing) return { state: "approved", identity: existing };
  ensureTable();
  // Only sessions this account started: a session id from someone else's verification can't be replayed here.
  const own = db().prepare("SELECT 1 FROM identity_sessions WHERE session_id = ? AND user_id = ?").get(sessionId, user.id);
  if (!own) throw new HttpError(404, "Verification session not found");

  const d = await didit<Decision>(`/session/${encodeURIComponent(sessionId)}/decision/`);
  if (d.vendor_data !== `monalyst-user-${user.id}`) throw new HttpError(404, "Verification session not found");
  db().prepare("UPDATE identity_sessions SET status = ? WHERE session_id = ?").run(d.status, sessionId);

  const status = d.status.toLowerCase();
  if (status === "approved") {
    const doc = (d.id_verifications ?? []).find((v) => (v.status ?? "").toLowerCase() === "approved") ?? d.id_verifications?.[0];
    const number = (doc?.document_number || doc?.personal_number || "").replace(/[\s-]/g, "").toUpperCase();
    const country = (doc?.issuing_state || "").trim().toUpperCase();
    if (!number || !country) {
      console.error(`Didit session ${sessionId} approved without document number or issuing state`);
      throw new HttpError(502, "Verification was approved but returned no document details. Please contact support.");
    }
    return { state: "approved", identity: linkPerson(user, "didit", `${country}:${number}`) };
  }
  if (status === "in review") return { state: "in_review", message: "Your verification is being reviewed. This usually takes a few minutes." };
  if (status === "declined" || status === "expired" || status === "abandoned" || status === "kyc expired")
    return { state: "declined", message: "Verification didn't go through. You can try again with a valid, original ID." };
  return { state: "pending", message: "Verification isn't finished yet. Complete the steps in the verification window." };
}
