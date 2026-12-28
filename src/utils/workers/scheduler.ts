import type { JobQueue } from "./queue";

function formatDateWib(date: Date): string {
  // Format YYYY-MM-DD pada zona waktu Asia/Jakarta
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function getHourBucket(date: Date): string {
  const day = formatDateWib(date);
  const hour = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    hour12: false,
  }).format(date);
  return `${day}T${hour}`;
}

function getWeekBucket(date: Date): string {
  // ISO week (Senin awal pekan) berbasis UTC offset +7 agar konsisten
  const wib = new Date(date.getTime() + 7 * 3600 * 1000);
  const tmp = new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function startScheduler(queue: JobQueue): () => void {
  const tick = () => {
    const now = new Date();
    const dayKey = formatDateWib(now);
    const hourKey = getHourBucket(now);
    const weekKey = getWeekBucket(now);

    // 1. Tiap 1 jam
    queue.enqueue({
      name: "sync_metrics",
      runKey: `hourly:sync_metrics:${hourKey}`,
      payload: { bucket: hourKey },
      maxAttempts: 6,
      timeoutMs: 20_000,
    });

    // 2. Tiap 1 hari
    queue.enqueue({
      name: "daily_settlement",
      runKey: `daily:daily_settlement:${dayKey}`,
      payload: { date: dayKey },
      maxAttempts: 10,
      timeoutMs: 60_000,
    });

    // 3. Tiap 1 pekan
    queue.enqueue({
      name: "weekly_archive",
      runKey: `weekly:weekly_archive:${weekKey}`,
      payload: { week: weekKey },
      maxAttempts: 12,
      timeoutMs: 180_000,
    });
  };

  // Jalankan sekali saat start agar tidak menunggu interval pertama
  tick();
  const timer = setInterval(tick, 30_000);

  return () => clearInterval(timer);
}