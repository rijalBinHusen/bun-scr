import type { Database } from "bun:sqlite";

export type JobStatus = "pending" | "running" | "completed" | "dead";

export interface EnqueueInput {
  name: string;
  runKey: string;
  payload?: Record<string, unknown>;
  runAt?: number;
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  timeoutMs?: number;
}

export interface JobRow {
  id: string;
  name: string;
  run_key: string;
  payload: string;
  status: JobStatus;
  attempts: number;
  max_attempts: number;
  base_delay_ms: number;
  max_delay_ms: number;
  timeout_ms: number;
  run_at: number;
  locked_by: string | null;
  locked_until: number | null;
  last_error: string | null;
}

export class JobQueue {
  constructor(private db: Database) {}

  enqueue(input: EnqueueInput): boolean {
    const now = Date.now();
    const id = crypto.randomUUID();

    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO jobs (
        id, name, run_key, payload, status, attempts,
        max_attempts, base_delay_ms, max_delay_ms, timeout_ms,
        run_at, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, 'pending', 0,
        ?, ?, ?, ?,
        ?, ?, ?
      )
    `);

    const res = stmt.run(
      id,
      input.name,
      input.runKey,
      JSON.stringify(input.payload ?? {}),
      input.maxAttempts ?? 8,
      input.baseDelayMs ?? 1000,
      input.maxDelayMs ?? 300_000,
      input.timeoutMs ?? 30_000,
      input.runAt ?? now,
      now,
      now
    );

    return res.changes > 0;
  }

  // Ambil 1 job siap jalan secara atomik menggunakan transaksi SQLite
  claimNext(workerId: string, leaseMs = 60_000): JobRow | null {
    const now = Date.now();
    const leaseUntil = now + leaseMs;

    const tx = this.db.transaction((): JobRow | null => {
      const row = this.db
        .prepare(`
          SELECT * FROM jobs
          WHERE status = 'pending' AND run_at <= ?
          ORDER BY run_at ASC, created_at ASC
          LIMIT 1
        `)
        .get(now) as JobRow | undefined;

      if (!row) return null;

      const updated = this.db
        .prepare(`
          UPDATE jobs
          SET status = 'running',
              locked_by = ?,
              locked_until = ?,
              updated_at = ?
          WHERE id = ? AND status = 'pending'
        `)
        .run(workerId, leaseUntil, now, row.id);

      if (updated.changes === 0) return null;

      return {
        ...row,
        status: "running",
        locked_by: workerId,
        locked_until: leaseUntil,
      };
    });

    return tx();
  }

  heartbeat(jobId: string, workerId: string, leaseMs = 60_000): void {
    const now = Date.now();
    this.db
      .prepare(`
        UPDATE jobs
        SET locked_until = ?, updated_at = ?
        WHERE id = ? AND status = 'running' AND locked_by = ?
      `)
      .run(now + leaseMs, now, jobId, workerId);
  }

  complete(jobId: string, workerId: string): void {
    const now = Date.now();
    this.db
      .prepare(`
        UPDATE jobs
        SET status = 'completed',
            locked_by = NULL,
            locked_until = NULL,
            completed_at = ?,
            updated_at = ?
        WHERE id = ? AND locked_by = ?
      `)
      .run(now, now, jobId, workerId);
  }

  // Hitung backoff eksponensial + jitter; jika habis -> pindah ke DLQ ('dead')
  failOrRetry(job: JobRow, workerId: string, errorMessage: string): JobStatus {
    const now = Date.now();
    const nextAttempt = job.attempts + 1;

    if (nextAttempt >= job.max_attempts) {
      this.db
        .prepare(`
          UPDATE jobs
          SET status = 'dead',
              attempts = ?,
              last_error = ?,
              locked_by = NULL,
              locked_until = NULL,
              updated_at = ?
          WHERE id = ? AND locked_by = ?
        `)
        .run(nextAttempt, errorMessage, now, job.id, workerId);

      return "dead";
    }

    const expDelay = job.base_delay_ms * 2 ** (nextAttempt - 1);
    const jitter = Math.floor(Math.random() * Math.min(1000, expDelay * 0.25));
    const delay = Math.min(expDelay + jitter, job.max_delay_ms);

    this.db
      .prepare(`
        UPDATE jobs
        SET status = 'pending',
            attempts = ?,
            run_at = ?,
            last_error = ?,
            locked_by = NULL,
            locked_until = NULL,
            updated_at = ?
        WHERE id = ? AND locked_by = ?
      `)
      .run(nextAttempt, now + delay, errorMessage, now, job.id, workerId);

    return "pending";
  }

  recordRun(
    jobId: string,
    attempt: number,
    workerId: string,
    startedAt: number,
    ok: boolean,
    error?: string
  ): void {
    this.db
      .prepare(`
        INSERT INTO job_runs (job_id, attempt, worker_id, started_at, finished_at, ok, error)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(jobId, attempt, workerId, startedAt, Date.now(), ok ? 1 : 0, error ?? null);
  }

  // Reclaim job yang nyangkut di 'running' karena worker crash / OOM
  reclaimStaleJobs(): number {
    const now = Date.now();
    const res = this.db
      .prepare(`
        UPDATE jobs
        SET status = 'pending',
            locked_by = NULL,
            locked_until = NULL,
            last_error = COALESCE(last_error, 'reclaimed from expired lease'),
            updated_at = ?
        WHERE status = 'running' AND locked_until IS NOT NULL AND locked_until < ?
      `)
      .run(now, now);

    return res.changes;
  }

  listDeadJobs(limit = 50): JobRow[] {
    return this.db
      .prepare(`SELECT * FROM jobs WHERE status = 'dead' ORDER BY updated_at DESC LIMIT ?`)
      .all(limit) as JobRow[];
  }

  // Replay manual job dari DLQ
  replayDeadJob(jobId: string): boolean {
    const now = Date.now();
    const res = this.db
      .prepare(`
        UPDATE jobs
        SET status = 'pending',
            attempts = 0,
            run_at = ?,
            locked_by = NULL,
            locked_until = NULL,
            updated_at = ?
        WHERE id = ? AND status = 'dead'
      `)
      .run(now, now, jobId);

    return res.changes > 0;
  }
}