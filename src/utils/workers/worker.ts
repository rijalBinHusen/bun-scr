import type { JobQueue, JobRow } from "./queue";

export type JobHandler = (
  payload: Record<string, unknown>,
  ctx: { signal: AbortSignal; job: JobRow }
) => Promise<void>;

export class WorkerPool {
  private handlers = new Map<string, JobHandler>();
  private running = false;

  constructor(
    private queue: JobQueue,
    private opts: {
      concurrency?: number;
      pollIntervalMs?: number;
      leaseMs?: number;
      onDeadLetter?: (job: JobRow, err: string) => void;
    } = {}
  ) {}

  register(name: string, handler: JobHandler): void {
    this.handlers.set(name, handler);
  }

  async start(): Promise<void> {
    this.running = true;
    const concurrency = this.opts.concurrency ?? 2;
    const pollMs = this.opts.pollIntervalMs ?? 500;
    const leaseMs = this.opts.leaseMs ?? 60_000;

    // Reclaim job nyangkut secara berkala
    const reclaimTimer = setInterval(() => {
      if (!this.running) return;
      const reclaimed = this.queue.reclaimStaleJobs();
      if (reclaimed > 0) {
        console.warn(`[reclaim] mengembalikan ${reclaimed} job ke pending`);
      }
    }, 15_000);

    const workers = Array.from({ length: concurrency }, (_, idx) =>
      this.loop(`worker-${idx + 1}`, pollMs, leaseMs)
    );

    await Promise.all(workers);
    clearInterval(reclaimTimer);
  }

  stop(): void {
    this.running = false;
  }

  private async loop(workerId: string, pollMs: number, leaseMs: number): Promise<void> {
    while (this.running) {
      const job = this.queue.claimNext(workerId, leaseMs);
      if (!job) {
        await Bun.sleep(pollMs);
        continue;
      }

      const startedAt = Date.now();
      const attemptNo = job.attempts + 1;
      const handler = this.handlers.get(job.name);

      const controller = new AbortController();
      const timeoutTimer = setTimeout(() => controller.abort(), job.timeout_ms);
      const heartbeatTimer = setInterval(
        () => this.queue.heartbeat(job.id, workerId, leaseMs),
        Math.max(5_000, Math.floor(leaseMs / 3))
      );

      try {
        if (!handler) {
          throw new Error(`Handler tidak terdaftar untuk job: ${job.name}`);
        }

        const payload = JSON.parse(job.payload) as Record<string, unknown>;
        await handler(payload, { signal: controller.signal, job });

        this.queue.recordRun(job.id, attemptNo, workerId, startedAt, true);
        this.queue.complete(job.id, workerId);
        console.log(`[ok] ${job.name} (${job.run_key}) attempt=${attemptNo}`);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        this.queue.recordRun(job.id, attemptNo, workerId, startedAt, false, message);

        const nextStatus = this.queue.failOrRetry(job, workerId, message);
        if (nextStatus === "dead") {
          console.error(`[dlq] ${job.name} (${job.run_key}) gagal permanen: ${message}`);
          this.opts.onDeadLetter?.(job, message);
        } else {
          console.warn(`[retry] ${job.name} (${job.run_key}) attempt=${attemptNo}: ${message}`);
        }
      } finally {
        clearTimeout(timeoutTimer);
        clearInterval(heartbeatTimer);
      }
    }
  }
}