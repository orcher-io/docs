// Waiting for events.
import { workflow, type Client, type WorkflowContext } from '@orcher/sdk';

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
