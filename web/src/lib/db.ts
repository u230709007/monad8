import "server-only";
import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { seed } from "./seed";

const DB_PATH = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "monalyst.db");

const globalForDb = globalThis as unknown as { __monalystDb?: DatabaseSync };

function open(): DatabaseSync {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA);
  migrate(db);
  const count = db.prepare("SELECT COUNT(*) AS n FROM projects").get() as { n: number };
  if (count.n === 0) seed(db);
  return db;
}

function migrate(db: DatabaseSync) {
  const cols = db.prepare("PRAGMA table_info(submissions)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "timesheet_id")) {
    db.exec("ALTER TABLE submissions ADD COLUMN timesheet_id INTEGER REFERENCES timesheets(id)");
  }
}

export function db(): DatabaseSync {
  if (!globalForDb.__monalystDb) globalForDb.__monalystDb = open();
  return globalForDb.__monalystDb;
}

/**
 * Random id of this database, created once. It is mixed into on-chain task ids so a reset or a
 * second environment sharing the vault can never reuse a task id that was already paid.
 */
export function installId(): string {
  const d = db();
  // Also created here: a connection opened before this table existed never re-runs SCHEMA.
  d.exec("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  d.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES ('install_id', ?)").run(crypto.randomBytes(16).toString("hex"));
  return (d.prepare("SELECT value FROM meta WHERE key = 'install_id'").get() as { value: string }).value;
}

/** Run fn inside a transaction. */
export function tx<T>(fn: () => T): T {
  const d = db();
  d.exec("BEGIN IMMEDIATE");
  try {
    const out = fn();
    d.exec("COMMIT");
    return out;
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  wallet_address  TEXT NOT NULL UNIQUE,                    -- sign-in identity and payout address (checksummed)
  name            TEXT NOT NULL,
  role            TEXT NOT NULL DEFAULT 'worker',          -- worker | reviewer
  payout_mode     TEXT NOT NULL DEFAULT 'instant',         -- instant | threshold | manual
  payout_threshold INTEGER NOT NULL DEFAULT 10000000,      -- micro-MON
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token       TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TEXT NOT NULL
);

-- Proof that an account belongs to a unique human. person_hash is an HMAC of the
-- provider's stable person id (KYC applicant, World ID nullifier...), never the raw id.
-- UNIQUE(person_hash) is what enforces one account per person across wallets.
CREATE TABLE IF NOT EXISTS identities (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  provider     TEXT NOT NULL,
  person_hash  TEXT NOT NULL UNIQUE,
  verified_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One-time Sign-In With Ethereum nonces.
CREATE TABLE IF NOT EXISTS auth_nonces (
  nonce       TEXT PRIMARY KEY,
  expires_at  INTEGER NOT NULL                             -- unix ms
);

CREATE TABLE IF NOT EXISTS projects (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  slug          TEXT NOT NULL UNIQUE,
  title         TEXT NOT NULL,
  summary       TEXT NOT NULL,
  instructions  TEXT NOT NULL,
  task_type     TEXT NOT NULL,                             -- compare | classify | rate
  hourly_rate   INTEGER NOT NULL,                          -- micro-MON per hour
  max_minutes   INTEGER NOT NULL,                          -- billable time cap per task
  review_mode   TEXT NOT NULL,                             -- auto | manual
  est_minutes   INTEGER NOT NULL,
  status        TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS tasks (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id  INTEGER NOT NULL REFERENCES projects(id),
  payload     TEXT NOT NULL,                               -- JSON
  gold        TEXT                                         -- JSON, hidden quality-check answer
);

CREATE TABLE IF NOT EXISTS submissions (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id       INTEGER NOT NULL REFERENCES tasks(id),
  user_id       INTEGER NOT NULL REFERENCES users(id),
  answer        TEXT NOT NULL,                             -- JSON
  status        TEXT NOT NULL DEFAULT 'pending_review',    -- pending_review | approved | rejected
  review_note   TEXT,
  reviewed_by   INTEGER REFERENCES users(id),
  time_spent_s  INTEGER NOT NULL DEFAULT 0,                -- measured on the server
  billed_s      INTEGER NOT NULL DEFAULT 0,                -- min(time_spent_s, project cap)
  amount        INTEGER NOT NULL DEFAULT 0,                -- hourly_rate * billed_s / 3600, micro-MON
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at   TEXT,
  UNIQUE (task_id, user_id)
);

-- When a worker opened a task: the server-side clock for hourly pay.
CREATE TABLE IF NOT EXISTS task_sessions (
  user_id     INTEGER NOT NULL REFERENCES users(id),
  task_id     INTEGER NOT NULL REFERENCES tasks(id),
  started_at  INTEGER NOT NULL,                            -- unix ms
  PRIMARY KEY (user_id, task_id)
);

-- Every money movement. amount in micro-MON.
CREATE TABLE IF NOT EXISTS ledger (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        INTEGER NOT NULL REFERENCES users(id),
  kind           TEXT NOT NULL,                            -- earning | withdrawal
  amount         INTEGER NOT NULL,
  submission_id  INTEGER UNIQUE REFERENCES submissions(id),
  wallet_address TEXT NOT NULL,
  paid_out       INTEGER NOT NULL DEFAULT 0,               -- earning sent straight to wallet
  trigger        TEXT,                                     -- task | manual | auto | wallet_change
  status         TEXT NOT NULL DEFAULT 'processing',       -- processing | confirmed | failed
  tx_hash        TEXT,
  error          TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Timesheet sessions: the timer a worker starts and pauses while tasking on a project.
-- Time is measured on the server: active_s is the closed running time, running_since the open stretch.
CREATE TABLE IF NOT EXISTS timesheets (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  code           TEXT NOT NULL UNIQUE,                     -- public session id shown to the worker
  user_id        INTEGER NOT NULL REFERENCES users(id),
  project_id     INTEGER NOT NULL REFERENCES projects(id),
  title          TEXT NOT NULL,
  active_s       INTEGER NOT NULL DEFAULT 0,
  running_since  INTEGER,                                  -- unix ms, NULL while paused
  started_at     INTEGER NOT NULL,                         -- unix ms
  ended_at       INTEGER                                   -- unix ms, NULL while open
);
CREATE INDEX IF NOT EXISTS idx_timesheet_user ON timesheets(user_id, project_id, started_at);

CREATE INDEX IF NOT EXISTS idx_ledger_user ON ledger(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_sub_user ON submissions(user_id, created_at);
`;
