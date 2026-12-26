// Loading data every night: content/guides/use-cases/data-processing/index.mdx.
import {
  Duration,
  ExecutionErrorCode,
  WorkflowError,
  task,
  workflow,
  type TaskContext,
  type WorkflowContext,
} from '@orcher/sdk';

export const listShops = task({
  name: 'list_shops',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, day: string): Promise<{ day: string; shops: string[] }> => {
    // The schedule always says "yesterday". Look up which date that is, and
    // read from your database which shops were open.
    const date = day === 'yesterday' ? '2026-12-25' : day;
    return { day: date, shops: ['oslo', 'bergen', 'paris', 'lagos'] };
  },
});

// [start:load]
export const loadShop = task({
  name: 'load_shop',
  retryPolicy: { maxAttempts: 5 },
  execute: async (_ctx: TaskContext, file: { day: string; shop: string }): Promise<void> => {
    if (file.shop === 'lagos') {
      throw new Error('the file has no prices');
    }
    // In one database transaction:
    // 1. Delete the rows of this shop and day from the draft table.
    // 2. Copy the rows of the file into the draft table.
    // 3. Put rows that make no sense, such as a price below zero, into a
    //    table of their own, so that someone can look at them.
    console.log(`${file.day} ${file.shop}: loaded`);
  },
});
// [end:load]

export const tellDataTeam = task({
  name: 'tell_data_team',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, text: string): Promise<void> => {
    // Send a message to the people who can repair a file.
    console.log(text);
  },
});

export const publishDay = task({
  name: 'publish_day',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, day: string): Promise<void> => {
    // Copy the day from the draft table to the table that the buyers see.
    // Replace what is there for this day, in one database transaction.
    console.log(`${day}: published`);
  },
});

export const tellBuyers = task({
  name: 'tell_buyers',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, text: string): Promise<void> => {
    // Send an email to the buyers.
    console.log(text);
  },
});

// [start:nightly]
export const nightlySales = workflow({
  name: 'nightly_sales',
  run: async (ctx: WorkflowContext, input: string): Promise<string[]> => {
    const { day, shops } = await ctx.executeTask(listShops, input);

    // 1. Load the files of all shops at the same time.
    let missing = await loadShops(ctx, day, shops);

    // 2. Some files are broken. Give the data team two hours to repair them,
    //    and then load only those again.
    if (missing.length > 0) {
      const text = `${day}: please repair the files of ${missing.join(', ')}`;
      await ctx.executeTask(tellDataTeam, text);
      await ctx.waitForEventWithTimeout<string>('repaired', Duration.fromHours(2));
      missing = await loadShops(ctx, day, missing);
    }

    // 3. Only now do the buyers see the new day, all shops at once.
    await ctx.executeTask(publishDay, day);
    const names = missing.join(', ') || 'none';
    await ctx.executeTask(tellBuyers, `${day}: the sales are ready, missing shops: ${names}`);
    return missing;
  },
});

/** Loads the files of these shops, and returns the shops that failed. */
async function loadShops(ctx: WorkflowContext, day: string, shops: string[]): Promise<string[]> {
  const load = async (shop: string): Promise<boolean> => {
    try {
      await ctx.executeTask(loadShop, { day, shop });
      return true;
    } catch (err) {
      if (err instanceof WorkflowError && err.code === ExecutionErrorCode.TASK_EXECUTION_FAILED) {
        return false;
      }
      throw err;
    }
  };
  const loaded = await Promise.all(shops.map(load));
  return shops.filter((_, i) => !loaded[i]);
}
// [end:nightly]
