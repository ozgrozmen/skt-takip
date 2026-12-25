declare module 'node-cron' {
  export interface ScheduledTask {
    start(): void;
    stop(): void;
  }
  export function validate(cronExpression: string): boolean;
  export function schedule(
    cronExpression: string,
    func: () => void | Promise<void>
  ): ScheduledTask;
}
