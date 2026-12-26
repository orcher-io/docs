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

export const checkCredit = task({
  name: 'check_credit',
  retryPolicy: { maxAttempts: 20 },
  execute: async (_ctx: TaskContext, documents: string): Promise<number> => {
    // Ask the credit agency. Return the score.
    console.log(`credit checked with ${documents}`);
    return 712;
  },
});

export const payOut = task({
  name: 'pay_out',
  retryPolicy: { maxAttempts: 20 },
  execute: async (_ctx: TaskContext, loanId: string): Promise<void> => {
    // Tell the bank to send the money. Use the loan ID as the payment reference,
    // so that a second try doesn't pay twice.
    console.log(`loan ${loanId} paid out`);
  },
});

// [start:loan]
const days = (n: number): Duration => Duration.fromHours(24 * n);

export const businessLoan = workflow({
  name: 'business_loan',
  run: async (ctx: WorkflowContext, loanId: string): Promise<string> => {
    // 1. Ask for the documents, and remind the customer every 5 days.
    let documents: string | null = null;
    for (const text of ['Send us your documents', 'We still need them', 'Last reminder']) {
      await ctx.executeTask(tell, { to: 'customer', text });
      documents = await ctx.waitForEventWithTimeout<string>('documents', days(5));
      if (documents !== null) break;
    }
    if (documents === null) return 'no documents';

    // 2. Check the credit, and let a person decide. After 2 days, ask the manager.
    const score = await ctx.executeTask(checkCredit, documents);
    let approved: boolean | null = null;
    for (const person of ['loan officer', 'manager']) {
      const text = `Loan ${loanId}, score ${score}. Do we approve it?`;
      await ctx.executeTask(tell, { to: person, text });
      approved = await ctx.waitForEventWithTimeout<boolean>('decision', days(2));
      if (approved !== null) break;
    }
    if (!approved) {
      await ctx.executeTask(tell, { to: 'customer', text: "We can't offer a loan" });
      return 'declined';
    }

    // 3. The offer is good for 30 days.
    await ctx.executeTask(tell, { to: 'customer', text: 'Please sign the offer' });
    const signed = await ctx.waitForEventWithTimeout<string>('signed', days(30));
    if (signed === null) return 'offer expired';

    // 4. Send the money.
    await ctx.executeTask(payOut, loanId);
    return 'paid out';
  },
});
// [end:loan]
