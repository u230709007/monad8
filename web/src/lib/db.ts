import "server-only";
import { createClient, type Client, type InArgs, type Transaction } from "@libsql/client";
import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { seed } from "./seed";

const DB_PATH = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "monalyst.db");

export type RunResult = { changes: number; lastInsertRowid: number };

export type Prepared = {
  get(...params: unknown[]): Promise<unknown>;
  all(...params: unknown[]): Promise<unknown[]>;
  run(...params: unknown[]): Promise<RunResult>;
};

/** Small subset of sqlite / libsql used across the app. */
export type Db = {
  exec(sql: string): Promise<void>;
  prepare(sql: string): Prepared;
};

const globalForDb = globalThis as unknown as { __monalystDb?: Promise<Db> };

function tursoConfigured(): boolean {
  return Boolean(process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN);
}

function wrapSqlite(native: DatabaseSync): Db {
  return {
    async exec(sql) {
      native.exec(sql);
    },
    prepare(sql) {
      const stmt = native.prepare(sql);
      return {
        async get(...params: unknown[]) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          return stmt.get(...(params as any[]));
        },
        async all(...params: unknown[]) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          return stmt.all(...(params as any[])) as unknown[];
        },
        async run(...params: unknown[]) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const r = stmt.run(...(params as any[]));
          return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
        },
      };
    },
  };
}

function wrapTurso(client: Client): Db {
  // Remote Turso/libSQL HTTP requests are autocommit, so BEGIN/COMMIT must use
  // the client's interactive transaction instead of separate execute() calls.
  let txn: Transaction | null = null;
  const executor = () => txn ?? client;

  async function endTxn(kind: "commit" | "rollback") {
    if (!txn) {
      if (kind === "commit") throw new Error("No Turso transaction is active");
      return;
    }
    const current = txn;
    txn = null;
    try {
      if (kind === "commit") await current.commit();
      else await current.rollback();
    } finally {
      current.close();
    }
  }

  return {
    async exec(sql) {
      for (const statement of splitSql(sql)) {
        const head = statement.replace(/\s+/g, " ").trim().toUpperCase();
        if (head === "BEGIN" || head.startsWith("BEGIN ")) {
          if (txn) throw new Error("A Turso transaction is already active");
          txn = await client.transaction("write");
          continue;
        }
        if (head === "COMMIT" || head === "END" || head === "END TRANSACTION") {
          await endTxn("commit");
          continue;
        }
        if (head === "ROLLBACK") {
          await endTxn("rollback");
          continue;
        }
        await executor().execute(statement);
      }
    },
    prepare(sql) {
      return {
        async get(...params: unknown[]) {
          const rs = await executor().execute({ sql, args: params as InArgs });
          return rs.rows[0];
        },
        async all(...params: unknown[]) {
          const rs = await executor().execute({ sql, args: params as InArgs });
          return rs.rows as unknown[];
        },
        async run(...params: unknown[]) {
          const rs = await executor().execute({ sql, args: params as InArgs });
          return { changes: Number(rs.rowsAffected), lastInsertRowid: Number(rs.lastInsertRowid ?? 0) };
        },
      };
    },
  };
}

function splitSql(sql: string): string[] {
  return sql
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

async function migrate(d: Db) {
  const cols = (await d.prepare("PRAGMA table_info(submissions)").all()) as { name: string }[];
  if (!cols.some((c) => c.name === "timesheet_id")) {
    await d.exec("ALTER TABLE submissions ADD COLUMN timesheet_id INTEGER REFERENCES timesheets(id)");
  }
}

async function open(): Promise<Db> {
  if (tursoConfigured()) {
    const client = createClient({
      url: process.env.TURSO_DATABASE_URL!,
      authToken: process.env.TURSO_AUTH_TOKEN!,
    });
    const d = wrapTurso(client);
    for (const statement of splitSql(SCHEMA)) {
      await client.execute(statement);
    }
    await migrate(d);
    const count = (await d.prepare("SELECT COUNT(*) AS n FROM projects").get()) as { n: number };
    if (count.n === 0) await seed(d);
    return d;
  }

  if (process.env.VERCEL) {
    throw new Error(
      "Serverless hosting needs Turso: set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Vercel environment variables.",
    );
  }

  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const native = new DatabaseSync(DB_PATH);
  native.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  native.exec(SCHEMA);
  await migrate(wrapSqlite(native));
  const count = native.prepare("SELECT COUNT(*) AS n FROM projects").get() as { n: number };
  if (count.n === 0) await seed(wrapSqlite(native));
  return wrapSqlite(native);
}

export async function db(): Promise<Db> {
  if (!globalForDb.__monalystDb) {
    globalForDb.__monalystDb = open().catch((err) => {
      globalForDb.__monalystDb = undefined;
      throw err;
    });
  }
  return globalForDb.__monalystDb;
}

/**
 * Random id of this database, created once. It is mixed into on-chain task ids so a reset or a
 * second environment sharing the vault can never reuse a task id that was already paid.
 */
export async function installId(): Promise<string> {
  const d = await db();
  await d.exec("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  await d.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES ('install_id', ?)").run(crypto.randomBytes(16).toString("hex"));
  return ((await d.prepare("SELECT value FROM meta WHERE key = 'install_id'").get()) as { value: string }).value;
}

/** Run fn inside a transaction. */
export async function tx<T>(fn: (d: Db) => Promise<T>): Promise<T> {
  const d = await db();
  await d.exec("BEGIN IMMEDIATE");
  try {
    const out = await fn(d);
    await d.exec("COMMIT");
    return out;
  } catch (e) {
    await d.exec("ROLLBACK");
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
  wallet_address  TEXT NOT NULL UNIQUE,
  name            TEXT NOT NULL,
  role            TEXT NOT NULL DEFAULT 'worker',
  payout_mode     TEXT NOT NULL DEFAULT 'instant',
  payout_threshold INTEGER NOT NULL DEFAULT 10000000,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token       TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS identities (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  provider     TEXT NOT NULL,
  person_hash  TEXT NOT NULL UNIQUE,
  verified_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS auth_nonces (
  nonce       TEXT PRIMARY KEY,
  expires_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS identity_sessions (
  session_id  TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status      TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS oauth_states (
  state       TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider    TEXT NOT NULL,
  expires_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS linked_accounts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider      TEXT NOT NULL,
  subject       TEXT NOT NULL,
  display_name  TEXT,
  profile_url   TEXT,
  linked_at     TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, provider),
  UNIQUE(provider, subject)
);

CREATE TABLE IF NOT EXISTS projects (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  slug          TEXT NOT NULL UNIQUE,
  title         TEXT NOT NULL,
  summary       TEXT NOT NULL,
  instructions  TEXT NOT NULL,
  task_type     TEXT NOT NULL,
  hourly_rate   INTEGER NOT NULL,
  max_minutes   INTEGER NOT NULL,
  review_mode   TEXT NOT NULL,
  est_minutes   INTEGER NOT NULL,
  status        TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS tasks (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id  INTEGER NOT NULL REFERENCES projects(id),
  payload     TEXT NOT NULL,
  gold        TEXT
);

CREATE TABLE IF NOT EXISTS submissions (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id       INTEGER NOT NULL REFERENCES tasks(id),
  user_id       INTEGER NOT NULL REFERENCES users(id),
  answer        TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending_review',
  review_note   TEXT,
  reviewed_by   INTEGER REFERENCES users(id),
  time_spent_s  INTEGER NOT NULL DEFAULT 0,
  billed_s      INTEGER NOT NULL DEFAULT 0,
  amount        INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at   TEXT,
  UNIQUE (task_id, user_id)
);

CREATE TABLE IF NOT EXISTS task_sessions (
  user_id     INTEGER NOT NULL REFERENCES users(id),
  task_id     INTEGER NOT NULL REFERENCES tasks(id),
  started_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, task_id)
);

CREATE TABLE IF NOT EXISTS ledger (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        INTEGER NOT NULL REFERENCES users(id),
  kind           TEXT NOT NULL,
  amount         INTEGER NOT NULL,
  submission_id  INTEGER UNIQUE REFERENCES submissions(id),
  wallet_address TEXT NOT NULL,
  paid_out       INTEGER NOT NULL DEFAULT 0,
  trigger        TEXT,
  status         TEXT NOT NULL DEFAULT 'processing',
  tx_hash        TEXT,
  error          TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS timesheets (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  code           TEXT NOT NULL UNIQUE,
  user_id        INTEGER NOT NULL REFERENCES users(id),
  project_id     INTEGER NOT NULL REFERENCES projects(id),
  title          TEXT NOT NULL,
  active_s       INTEGER NOT NULL DEFAULT 0,
  running_since  INTEGER,
  started_at     INTEGER NOT NULL,
  ended_at       INTEGER
);

CREATE INDEX IF NOT EXISTS idx_timesheet_user ON timesheets(user_id, project_id, started_at);
CREATE INDEX IF NOT EXISTS idx_ledger_user ON ledger(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_sub_user ON submissions(user_id, created_at);
`;
