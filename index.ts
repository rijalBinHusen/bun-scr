import { OrlasoftSupport } from "./src/app/antrian2/omzet";

const o = new OrlasoftSupport();
o.createReportBasedOnOrlansoftSupport();

// type TaskFn = () => void | Promise<void>;

// interface WindowSchedulerOptions {
//   startHour?: number; // Default: 7 (07:00)
//   endHour?: number;   // Default: 12 (12:00)
//   intervalMinutes?: number; // Default: 5
// }

// /**
//  * Starts a scheduler that runs `task` every `intervalMinutes`
//  * within [startHour:00, endHour:00] in the local runtime timezone.
//  * Returns a stop function to clear the interval.
//  */
// export function startWindowScheduler(
//   task: TaskFn,
//   options: WindowSchedulerOptions = {}
// ): () => void {
//   const startHour = options.startHour ?? 7;
//   const endHour = options.endHour ?? 12;
//   const intervalMinutes = options.intervalMinutes ?? 5;

//   const startMinutes = startHour * 60;
//   const endMinutes = endHour * 60;
//   const intervalMs = intervalMinutes * 60 * 1000;

//   const isWithinWindow = (date: Date = new Date()): boolean => {
//     const currentMinutes = date.getHours() * 60 + date.getMinutes();
//     return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
//   };

//   const tick = async () => {
//     if (!isWithinWindow()) return;
//     await task();
//   };

//   // Run immediately if started inside the window, then repeat on interval
//   void tick();
//   const timerId = setInterval(() => {
//     void tick();
//   }, intervalMs);

//   return () => clearInterval(timerId);
// }

// // Example usage:
// const stopScheduler = startWindowScheduler(async () => {
//   console.log("Running scheduled job at", new Date().toISOString());
// });

// // Later, if needed:
// // stopScheduler();