// A workflow that runs for two weeks: content/guides/patterns/long-running/index.mdx.
// [start:trial]
import { Duration, task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

export const sendEmail = task({
  name: 'send_email',
  retryPolicy: { maxAttempts: 5 },
  execute: async (_ctx: TaskContext, email: { to: string; text: string }): Promise<void> => {
    // Send the email here.
    console.log(`to ${email.to}: ${email.text}`);
  },
});

export const closeTrial = task({
  name: 'close_trial',
  retryPolicy: { maxAttempts: 20 },
  execute: async (_ctx: TaskContext, address: string): Promise<void> => {
    // Move the account to the free plan here.
    console.log(`trial of ${address} closed`);
  },
});

const messages = [
  { text: 'Welcome! Your trial lasts 14 days.', days: 7 },
  { text: 'You have a week left.', days: 6 },
  { text: 'Your trial ends tomorrow.', days: 1 },
];

export const freeTrial = workflow({
  name: 'free_trial',
  run: async (ctx: WorkflowContext, address: string): Promise<string> => {
    for (const { text, days } of messages) {
      await ctx.executeTask(sendEmail, { to: address, text });

      // Wait until the customer picks a plan, or the days have passed.
      const plan = await ctx.waitForEventWithTimeout<string>(
        'upgraded',
        Duration.fromHours(24 * days),
      );
      if (plan !== null) {
        return plan;
      }
    }

    await ctx.executeTask(closeTrial, address);
    return 'free';
  },
});
// [end:trial]
