// Waiting for events.
import { task, workflow, type Client, type TaskContext, type WorkflowContext } from '@orcher/sdk';

// [start:wait]
interface Decision {
  approved: boolean;
  by: string;
}

export const approveExpense = workflow({
  name: 'approve_expense',
  run: async (ctx: WorkflowContext, expenseId: string): Promise<string> => {
    const decision = await ctx.waitForEvent<Decision>('decision');

    if (!decision.approved) {
      return `${expenseId} rejected by ${decision.by}`;
    }
    return `${expenseId} approved by ${decision.by}`;
  },
});
// [end:wait]

// [start:send]
export async function sendDecision(client: Client, workflowId: string): Promise<void> {
  const handle = client.getWorkflowHandle({ workflowId });
  const decision: Decision = { approved: true, by: 'ada' };
  await handle.sendEvent('decision', decision);
}
// [end:send]

// [start:chain]
export const approveLargeExpense = workflow({
  name: 'approve_large_expense',
  run: async (ctx: WorkflowContext, expenseId: string): Promise<string> => {
    for (const name of ['manager_decision', 'finance_decision']) {
      const decision = await ctx.waitForEvent<Decision>(name);
      if (!decision.approved) {
        return `${expenseId} rejected by ${decision.by}`;
      }
    }
    return `${expenseId} approved`;
  },
});
// [end:chain]

// [start:child]
const chargeOrder = task({
  name: 'charge_order',
  execute: async (_ctx: TaskContext, orderId: string): Promise<string> => `ch_${orderId}`,
});

export const prepareOrder = workflow({
  name: 'prepare_order',
  run: async (ctx: WorkflowContext, orderId: string): Promise<string> => {
    // Reserve the stock here, then hold the parcel until the money is in.
    const chargeId = await ctx.waitForEvent<string>('paid');
    return `${orderId} sent, paid with ${chargeId}`;
  },
});

export const sellOrder = workflow({
  name: 'sell_order',
  run: async (ctx: WorkflowContext, orderId: string): Promise<string> => {
    // Starting the child doesn't wait for it, so both go on side by side.
    const child = await ctx.startChildWorkflow<string>('prepare_order', orderId);

    const chargeId = await ctx.executeTask(chargeOrder, orderId);
    await child.sendEvent('paid', chargeId);

    return child.result();
  },
});
// [end:child]
