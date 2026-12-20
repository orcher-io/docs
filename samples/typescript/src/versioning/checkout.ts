// A workflow changed with ctx.patched: content/guides/core/journaling/versioning.mdx.
import { task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

export const checkFraud = task({
  name: 'checkFraud',
  execute: async (_ctx: TaskContext, orderId: string): Promise<boolean> => {
    // Call your fraud service here.
    return orderId.length > 0;
  },
});

export const charge = task({
  name: 'charge',
  execute: async (_ctx: TaskContext, orderId: string): Promise<string> => {
    // Call your payment provider here.
    return `ch_${orderId}`;
  },
});

// [start:patched]
export const checkout = workflow({
  name: 'checkout',
  run: async (ctx: WorkflowContext, orderId: string): Promise<string> => {
    // New: screen the order before charging it. Runs that were already
    // past this point when the change shipped keep the old path.
    if (ctx.patched('fraud-check')) {
      await ctx.executeTask(checkFraud, orderId);
    }
    return ctx.executeTask(charge, orderId);
  },
});
// [end:patched]
