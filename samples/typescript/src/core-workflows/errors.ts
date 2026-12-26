// Handling a task that fails.
import { WorkflowError, task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

// [start:handle]
class CardDeclined extends Error {
  override name = 'CardDeclined';
  nonRetryable = true;
}

export const chargeCustomer = task({
  name: 'charge_customer',
  retryPolicy: { maxAttempts: 5 },
  execute: async (_ctx: TaskContext, card: string): Promise<string> => {
    // Call your payment provider here. A network error is tried again.
    if (card === 'expired') {
      throw new CardDeclined('the card has expired');
    }
    return `paid with ${card}`;
  },
});

export const payOrder = workflow({
  name: 'pay_order',
  run: async (ctx: WorkflowContext, card: string): Promise<string> => {
    try {
      return await ctx.executeTask(chargeCustomer, card);
    } catch (error) {
      if (error instanceof WorkflowError && error.taskErrorType === 'CardDeclined') {
        return 'ask for another card';
      }
      throw error;
    }
  },
});
// [end:handle]
