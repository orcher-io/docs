// A payment that takes a month: content/guides/use-cases/financial-workflows/index.mdx.
import { Duration, task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

export const checkRisk = task({
  name: 'check_risk',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, planId: string): Promise<number> => {
    // Ask your risk service. Return a score from 0 to 100.
    return planId.startsWith('risky') ? 90 : 10;
  },
});

export const askRiskTeam = task({
  name: 'ask_risk_team',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, planId: string): Promise<void> => {
    // Open a case for the risk team, with a link to the plan.
    console.log(`${planId}: please review`);
  },
});

export const emailCustomer = task({
  name: 'email_customer',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, notice: { planId: string; text: string }): Promise<void> => {
    // Send an email to the customer who owns the plan.
    console.log(`${notice.planId}: ${notice.text}`);
  },
});

// [start:charge]
export const chargePlan = task({
  name: 'charge_plan',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, paymentId: string): Promise<boolean> => {
    // Send the payment ID to the payment service as the idempotency key.
    // Return true if the card was charged, and false if it was declined.
    // If the service doesn't answer, throw an error. The task then runs again.
    const declined = paymentId.startsWith('no-money');
    console.log(`${paymentId}: ${declined ? 'declined' : 'charged'}`);
    return !declined;
  },
});
// [end:charge]

export const suspendPlan = task({
  name: 'suspend_plan',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, planId: string): Promise<void> => {
    console.log(`${planId}: suspended`);
  },
});

export const refundPlan = task({
  name: 'refund_plan',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, paymentId: string): Promise<void> => {
    // Refund by payment ID, so that a second try doesn't refund twice.
    console.log(`${paymentId}: refunded`);
  },
});

// [start:renewal]
const days = (n: number): Duration => Duration.fromHours(24 * n);

export const renewPlan = workflow({
  name: 'renew_plan',
  run: async (ctx: WorkflowContext, planId: string): Promise<string> => {
    // 1. A person looks at risky payments. No answer means no.
    if ((await ctx.executeTask(checkRisk, planId)) > 80) {
      await ctx.executeTask(askRiskTeam, planId);
      const approved = await ctx.waitForEventWithTimeout<boolean>('reviewed', days(2));
      if (!approved) return 'refused';
    }

    // 2. Charge the card. If it is declined, wait for a new card and try again.
    let paid: string | null = null;
    for (let attempt = 1; attempt <= 3 && paid === null; attempt++) {
      if (attempt > 1) {
        const text = 'Your card was declined. Please check it.';
        await ctx.executeTask(emailCustomer, { planId, text });
        await ctx.waitForEventWithTimeout<string>('card_updated', days(3));
      }
      const paymentId = `${planId}-${attempt}`;
      if (await ctx.executeTask(chargePlan, paymentId)) paid = paymentId;
    }
    if (paid === null) {
      await ctx.executeTask(suspendPlan, planId);
      return 'suspended';
    }
    await ctx.executeTask(emailCustomer, { planId, text: 'Thank you for your payment' });

    // 3. The customer can ask for a refund for 30 days.
    const refund = await ctx.waitForEventWithTimeout<string>('refund', days(30));
    if (refund === null) return 'paid';
    await ctx.executeTask(refundPlan, paid);
    await ctx.executeTask(emailCustomer, { planId, text: 'Your money is on its way' });
    return 'refunded';
  },
});
// [end:renewal]
