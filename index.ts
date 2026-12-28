import { OrlasoftSupport } from "./src/app/antrian2/omzet";
import { readFile, writeFile, access, rename, copyFile, unlink } from "node:fs/promises";
import { GetDOPlan } from "./src/app/warehouses/do_plan/fetcher";

async function test () {
    const d = new GetDOPlan();
    const e = await d.getListPlanItem();
    console.log(JSON.stringify(e))
}

// const o = new OrlasoftSupport();

// export async function startAll() {

//     const schedules: ISchedule[] = [
//         // senin 07.30
//         { days: [1], hours: 7, minutes: 30, domain: "farm-data-omzet", function: () => o.createReportBasedOnOrlansoftSupport() },
//     ];

//     const scheduler = new DomainScheduler(schedules);
//     scheduler.start();
// }

// /**
//  * Interface for the schedule configuration passed to the constructor.
//  * Day is 0 (Sunday) to 6 (Saturday).
//  */
// interface ISchedule {
//   domain: string;
//   days: number[];
//   hours: number|null;
//   minutes: number;
//   function(): Promise<true|Error>;
// }

// /**
//  * Interface for storing execution status.
//  */
// interface IExecutionLog {
//   domain: string;
//   lastExecution: Date;
//   nextExecution: Date;
//   isSuccess: boolean;
// }

// interface IErrorExecutionLog {
//   domain: string;
//   timestamp: Date;
//   log: string;
// }

// class DomainScheduler {
//   private schedules: ISchedule[];
  
//   // The private variable to store execution logs as requested
//   private _executionLogs: IExecutionLog[] = [];
//   private _errorExecutionLogs: IErrorExecutionLog[] = [];

//   // Private variable to chain executions sequentially
//   private executions: Promise<void> = Promise.resolve();
//   private loggerExecutions: Promise<void> = Promise.resolve();
  
//   private intervalId: NodeJS.Timeout | null = null;
//   private timeoutId: NodeJS.Timeout | null = null;
//   private readonly SCAN_INTERVAL_MS = 5 * 60 * 1000;
// //   private isDev = config.mode == "dev"
//   private logFilePath = "executions.json";

//   constructor(schedules: ISchedule[]) {
//     this.schedules = schedules;
//   }

//   /**
//    * Starts the scheduler loop.
//    * Syncs with the runtime clock to run on 5-minute marks (e.g., :00, :05, :10).
//    */
//   public start(): void {
//     if (this.intervalId || this.timeoutId) {
//     //   console.warn("Scheduler is already running.");
//       return;
//     }

//     // console.log("Scheduler started. Syncing with clock...");
    
//     const now = new Date();
//     const minutes = now.getMinutes();
//     const seconds = now.getSeconds();
//     const milliseconds = now.getMilliseconds();

//     // Calculate time until next 5-minute mark
//     // Example: If 10:02, remainder is 2. 5 - 2 = 3 minutes to next slot (10:05).
//     const minutesToNext = (this.SCAN_INTERVAL_MS / (60 * 1000)) - (minutes % (this.SCAN_INTERVAL_MS / (60 * 1000)));
//     const delay = (minutesToNext * 60 * 1000) - (seconds * 1000) - milliseconds;

//     // if(this.isDev) {
//     //     console.log(`Waiting ${Math.ceil(delay / 1000)}s to align with next ${this.SCAN_INTERVAL_MS  / (60 * 1000)} minutes interval.`);
//     // }
    
//     // Wait for the sync point
//     this.timeoutId = setTimeout(() => {
//       const d = new Date();
//       this.scan(d); // Run exactly at the aligned time
//       this.timeoutId = null; // Clear the timeout flag

//       // Start the regular interval from this point
//       this.intervalId = setInterval(() => {
//         const d = new Date();
//         this.scan(d);
//       }, this.SCAN_INTERVAL_MS);
//     }, delay);
//   }

//   /**
//    * Stops the scheduler loop.
//    */
//   public stop(): void {
//     if (this.intervalId) {
//       clearInterval(this.intervalId);
//       this.intervalId = null;
//     }
    
//     if (this.timeoutId) {
//       clearTimeout(this.timeoutId);
//       this.timeoutId = null;
//     }
    
//     // console.log("Scheduler stopped.");
//   }

//   /**
//    * Getter to view the logs (for debugging/verification purposes)
//    */
//   public get executionLogs(): IExecutionLog[] {
//     return this._executionLogs;
//   }

//   /**
//    * Scans schedules to determine which domains to run.
//    * This runs every 5 minutes.
//    */
//   scan(now: Date): void {
//     // const now = new Date();
//     // const currentDay = now.getDay();
//     const currentHour = now.getHours();
//     const currentMinute = now.getMinutes();

//     // if(this.isDev) {
//     //   console.log(`Scanning at ${now.toISOString()}...`);
//     // }

//     this.schedules.forEach((schedule) => {
//       // Logic: Check if the schedule matches current time.
//       let isNeedToExecute = false;
//       // if hours null, it means running every minutes
//       if(schedule.hours == null) isNeedToExecute = currentMinute % schedule.minutes == 0
      
//       // else it running once a day,
//       // need to execute = true if
//         // schedule.days.length === 0 // it means run every day
//         // OR current day includes on schedule.days
//         // AND current hours == schedule.hours
//         // AND isNeedToExecute == false
//       const isTimeMatched = (!schedule.days.length || schedule.days.includes(now.getDay())) && schedule.hours == currentHour && !isNeedToExecute;

//       if(isTimeMatched) {

//         // because 9:5, and 9:55 could running together
//         isNeedToExecute = currentMinute === schedule.minutes;
//         // if last execution fail, run it again;
//         if(!isNeedToExecute) {
//           // get last record
//           const findIndex = this._executionLogs.findIndex((rec) => rec.domain == schedule.domain);
//           // if founded check is last executed === false 
//           if(findIndex > -1) this._executionLogs[findIndex] && this._executionLogs[findIndex].isSuccess == false;
//           //   else then mark it as need to execute
//           else isNeedToExecute = true
//         }
//       }
      
//       // decision to execute
//       if (isNeedToExecute) {
//         // Chain the execution to the executions promise
//         // This ensures they run one by one
//         this.executions = this.executions
//             .then(async () => {
//               let run: true|Error = new Error("Function not executed");
//               try {
//                 run = await schedule.function();
//               } catch (err) {
//                 console.error(`Failed to get run for ${schedule.domain}`, err);
//                 run = err instanceof Error ? err : new Error(String(err));
//               }
//               // This will now execute even if schedule.function() failed
//               await this.executeDomain(schedule, run); 
//             })
//             .catch((err) => {
//               // This catches errors from executeDomain or logic outside the try/catch
//               console.error(`Critical error in execution chain`, err);
//             });
//       }
//     });
//   }

//   /**
//    * Executes the domain logic and updates the private variable.
//    * Marked as async to be compatible with Promise chaining.
//    */
//   private async executeDomain(schedule: ISchedule, isSuccess: true|Error): Promise<void> {
//     const now = new Date();
//     // if(this.isDev) {
//     //     console.log(`Executing domain: ${schedule.domain}`);
//     // }
//     // Calculate the next execution date (adds 1 week)
//     const nextDate = this.calculateNextDate(schedule);

//     // Update the private variable
//     const existingLogIndex = this._executionLogs.findIndex(
//       (log) => log.domain === schedule.domain
//     );

//     const newLogEntry: IExecutionLog = {
//       domain: schedule.domain,
//       lastExecution: now,
//       nextExecution: nextDate,
//       isSuccess: isSuccess === true
//     };

//     if (existingLogIndex > -1) {
//       // Update existing entry
//       this._executionLogs[existingLogIndex] = newLogEntry;
//     } else {
//       // Add new entry
//       this._executionLogs.push(newLogEntry);
//     }

//     // error log
//     if(isSuccess !== true) {
//       this._errorExecutionLogs.push({
//         domain: schedule.domain,
//         timestamp: now,
//         log: JSON.stringify(isSuccess)
//       })

//       this.loggerExecutions = this.loggerExecutions.then( async() => {
//           await this.atomicWrite("log.error.json", JSON.stringify(this._errorExecutionLogs))
//       })
//     }
    
//     // console.log(`Updated logs for ${schedule.domain}. Next run: ${nextDate.toISOString()}`);
    
//     this.loggerExecutions = this.loggerExecutions.then( async() => {
//         await this.atomicWrite(this.logFilePath, JSON.stringify(this._executionLogs))
//     })

    
//     // Explicitly return void promise
//     return Promise.resolve();
//   }

//   /**
//    * Helper to calculate the next occurrence of this schedule (usually +1 week)
//    */
//   private calculateNextDate(schedule: ISchedule): Date {
//     const now = new Date();
//     const next = new Date();
    
//     // Set time
//     if(schedule.hours) next.setHours(schedule.hours);
//     next.setMinutes(schedule.minutes);
//     next.setSeconds(0);
//     next.setMilliseconds(0);

//     // Calculate day difference
//     // (TargetDay + 7 - CurrentDay) % 7 gives days until next occurrence
//     let dayDiff = 0;
//     // if(schedule.day) dayDiff = (schedule.day + 7 - now.getDay()) % 7;

//     // If dayDiff is 0 (today) but time has passed, add 7 days (next week)
//     if (dayDiff === 0 && next <= now) dayDiff = 7;

//     next.setDate(now.getDate() + dayDiff);
//     return next;
//   }

//   private async atomicWrite(filePath: string, content: string) {
    
//     const tmp = filePath + ".tmp";

//     await writeFile(tmp, content, "utf-8");

//     for (let i = 0; i < 5; i++) {
//       try {
//         await rename(tmp, filePath);
//         return;
//       } catch (err: any) {
//         if (err.code !== "EBUSY" && err.code !== "EPERM") {
//           throw err;
//         }
//         await new Promise(r => setTimeout(r, 50 * (i + 1)));
//       }
//     }

//     // last resort (Windows / Docker safe)
//     await copyFile(tmp, filePath);
//     await unlink(tmp);
//   }
  
// }
