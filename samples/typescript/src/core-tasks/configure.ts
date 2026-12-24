// Task options, options for one call, and long tasks.
// [start:define]
import { task, type TaskContext } from '@orcher/sdk';

export const buildReport = task({
  name: 'build_report',
  retryPolicy: {
    maxAttempts: 5,
    initialInterval: 2_000,
    maxInterval: 60_000,
    backoffCoefficient: 2,
  },
  timeout: 600_000,
  execute: async (ctx: TaskContext, month: string): Promise<string> => {
    console.log(`attempt ${ctx.attempt()} for ${month}`);
    // Build the report here.
    return `reports/${month}.pdf`;
  },
});
// [end:define]

// [start:call]
import { Duration, workflow, type WorkflowContext } from '@orcher/sdk';

export const previewReport = workflow({
  name: 'preview_report',
  run: async (ctx: WorkflowContext, month: string): Promise<string> =>
    ctx.executeTask(buildReport, month, {
      timeout: Duration.fromSeconds(30),
      queueTimeout: Duration.fromSeconds(10),
    }),
});
// [end:call]

// [start:long]
export const importRows = task({
  name: 'import_rows',
  timeout: 3_600_000,
  execute: async (ctx: TaskContext, rows: string[]): Promise<number> => {
    for (const [index, row] of rows.entries()) {
      if (ctx.isCancelled()) {
        // Clean up here, then stop.
        throw new Error('canceled');
      }
      // Write the row here.
      console.log(`row ${row}`);
      await ctx.heartbeatWithDetails({ done: index + 1 });
    }
    return rows.length;
  },
});
// [end:long]
