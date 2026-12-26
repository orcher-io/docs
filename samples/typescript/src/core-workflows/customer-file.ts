// A customer imports a file: content/guides/learning/data-engineers/etl-pipelines.mdx.
import {
  Duration,
  ExecutionErrorCode,
  WorkflowError,
  task,
  workflow,
  type TaskContext,
  type WorkflowContext,
} from '@orcher/sdk';

const BATCH = 5_000;

export const checkFile = task({
  name: 'check_file',
  retryPolicy: { maxAttempts: 3 },
  timeout: 600_000,
  execute: async (_ctx: TaskContext, file: string): Promise<{ rows: number; bad: number }> => {
    // Read the whole file once. Write the rows that can't be imported to a
    // second file, with the reason for each, so that the customer can see them.
    return { rows: 23_000, bad: file.startsWith('clean') ? 0 : 12 };
  },
});

// [start:batch]
export const saveRows = task({
  name: 'save_rows',
  retryPolicy: { maxAttempts: 5 },
  execute: async (
    _ctx: TaskContext,
    { file, first }: { file: string; first: number }
  ): Promise<void> => {
    if (file.includes('broken') && first === 10_000) {
      throw new Error('the database refuses these rows');
    }
    // In one database transaction:
    // 1. Read the next 5,000 rows of the file, starting at this one.
    // 2. Save the good ones, each with the name of the file and its row number.
    //    Skip a row that is already there (ON CONFLICT DO NOTHING).
    console.log(`${file}: saved from row ${first}`);
  },
});
// [end:batch]

export const removeRows = task({
  name: 'remove_rows',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, file: string): Promise<void> => {
    // Delete every row that was saved with the name of this file.
    console.log(`${file}: removed all rows`);
  },
});

export const sendMail = task({
  name: 'send_mail',
  retryPolicy: { maxAttempts: 5 },
  execute: async (_ctx: TaskContext, text: string): Promise<void> => {
    console.log(text);
  },
});

// [start:import]
export const importFile = workflow({
  name: 'import_file',
  run: async (ctx: WorkflowContext, file: string): Promise<string> => {
    // 1. Check all rows before the first one is saved.
    const { rows: total, bad } = await ctx.executeTask(checkFile, file);
    let done = 0;
    ctx.registerQueryHandler('progress', () => ({ done, total }));

    // 2. Some rows are bad. Let the customer decide, for up to a week.
    if (bad > 0) {
      const text = `${file}: ${bad} rows can't be imported. Go on without them?`;
      await ctx.executeTask(sendMail, text);
      const week = Duration.fromHours(7 * 24);
      const answer = await ctx.waitForEventWithTimeout<string>('answer', week);
      if (answer !== 'go on') return 'stopped';
    }

    // 3. Save the rows, one batch after the other.
    while (done < total) {
      try {
        await ctx.executeTask(saveRows, { file, first: done });
      } catch (err) {
        const failed =
          err instanceof WorkflowError && err.code === ExecutionErrorCode.TASK_EXECUTION_FAILED;
        if (!failed) throw err;
        // Half an import helps nobody, so take back the other batches.
        await ctx.executeTask(removeRows, file);
        await ctx.executeTask(sendMail, `${file}: nothing was imported`);
        return 'failed';
      }
      done = Math.min(done + BATCH, total);
    }

    // 4. It was the wrong file? The customer has a day to undo it.
    await ctx.executeTask(sendMail, `${file}: done. You can undo it for a day.`);
    const undo = await ctx.waitForEventWithTimeout<boolean>('undo', Duration.fromHours(24));
    if (undo === null) return 'imported';
    await ctx.executeTask(removeRows, file);
    return 'undone';
  },
});
// [end:import]
