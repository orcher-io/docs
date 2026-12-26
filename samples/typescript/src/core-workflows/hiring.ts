// A process that takes weeks: content/guides/patterns/long-running/index.mdx.
import { Duration, task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

export const tell = task({
  name: 'tell',
  retryPolicy: { maxAttempts: 20 },
  execute: async (_ctx: TaskContext, message: { to: string; text: string }): Promise<void> => {
    // Send an email, or a message in your office chat.
    console.log(`to the ${message.to}: ${message.text}`);
  },
});

export const orderLaptop = task({
  name: 'order_laptop',
  retryPolicy: { maxAttempts: 20 },
  execute: async (_ctx: TaskContext, order: { name: string; model: string }): Promise<void> => {
    // Use the name as the order reference, so that a second try doesn't order twice.
    console.log(`ordered for ${order.name}: ${order.model}`);
  },
});

export const daysUntilStart = task({
  name: 'days_until_start',
  retryPolicy: { maxAttempts: 20 },
  execute: async (_ctx: TaskContext, _name: string): Promise<number> => {
    // Read the start date from your HR system. Return the days until then.
    return 21;
  },
});

export const createAccounts = task({
  name: 'create_accounts',
  retryPolicy: { maxAttempts: 20 },
  execute: async (_ctx: TaskContext, name: string): Promise<void> => {
    // Create the email address, and give access to your tools.
    console.log(`accounts created for ${name}`);
  },
});

// [start:hire]
const days = (n: number): Duration => Duration.fromHours(24 * n);

export const newHire = workflow({
  name: 'new_hire',
  run: async (ctx: WorkflowContext, name: string): Promise<string> => {
    // 1. Send the contract, and remind the new hire every 5 days.
    let signed: string | null = null;
    for (const text of [
      'Please sign your contract',
      'We still need your signature',
      'Last reminder',
    ]) {
      await ctx.executeTask(tell, { to: 'new hire', text });
      signed = await ctx.waitForEventWithTimeout<string>('signed', days(5));
      if (signed !== null) break;
    }
    if (signed === null) return 'not signed';

    // 2. Ask the manager which laptop to order. After 2 days, ask the department head.
    let laptop: string | null = null;
    for (const person of ['manager', 'department head']) {
      await ctx.executeTask(tell, { to: person, text: `Which laptop does ${name} need?` });
      laptop = await ctx.waitForEventWithTimeout<string>('laptop', days(2));
      if (laptop !== null) break;
    }
    await ctx.executeTask(orderLaptop, { name, model: laptop ?? 'standard' });

    // 3. Sleep until the first day.
    await ctx.sleep(days(await ctx.executeTask(daysUntilStart, name)));
    await ctx.executeTask(createAccounts, name);

    // 4. A month later, remind the manager to talk to them.
    await ctx.sleep(days(30));
    const text = `${name} started a month ago. How is it going?`;
    await ctx.executeTask(tell, { to: 'manager', text });
    return 'settled in';
  },
});
// [end:hire]
