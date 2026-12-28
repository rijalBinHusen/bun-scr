import { Database } from "bun:sqlite";

export function createDb(path = "./jobs.sqlite") {
  const db = new Database(path, { create: true });

  // WAL meningkatkan konkurensi baca/tulis pada single-node worker
  db.run("PRAGMA journal_mode = WAL;");
  db.run("PRAGMA synchronous = NORMAL;");
  db.run("PRAGMA busy_timeout = 5000;");
  db.run("PRAGMA foreign_keys = ON;");

  db.run(`
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      run_key TEXT NOT NULL UNIQUE, -- idempotency key per bucket jadwal
      payload TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'dead')),
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 8,
      base_delay_ms INTEGER NOT NULL DEFAULT 1000,
      max_delay_ms INTEGER NOT NULL DEFAULT 300000,
      timeout_ms INTEGER NOT NULL DEFAULT 30000,
      run_at INTEGER NOT NULL,          -- epoch ms
      locked_by TEXT,
      locked_until INTEGER,     -- epoch ms (lease / visibility timeout)
      last_error TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      completed_at INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_jobs_poll
      ON jobs (status, run_at);

    CREATE INDEX IF NOT EXISTS idx_jobs_lease
      ON jobs (status, locked_until);

    CREATE TABLE IF NOT EXISTS job_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      attempt INTEGER NOT NULL,
      worker_id TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      finished_at INTEGER,
      ok INTEGER NOT NULL,
      error TEXT
    );
  `);

  return db;
}