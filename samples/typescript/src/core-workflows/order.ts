// The first workflow a reader writes.
// [start:define]
import { task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

export interface Order {
  orderId: string;
  email: string;
}

export const chargeCard = task({
  name: 'charge_card',
  execute: async (_ctx: TaskContext, order: Order): Promise<string> => {
    // Call your payment provider here.
    return `ch_${order.orderId}`;
  },
});

export const sendReceipt = task({
  name: 'send_receipt',
  execute: async (_ctx: TaskContext, order: Order): Promise<void> => {
    // Send the email here.
    console.log(`receipt sent to ${order.email}`);
  },
});

export const processOrder = workflow({
  name: 'process_order',
  run: async (ctx: WorkflowContext, order: Order): Promise<string> => {
    const chargeId = await ctx.executeTask(chargeCard, order);

    // If the worker crashes here, the card isn't charged again.
    await ctx.executeTask(sendReceipt, order);
    return chargeId;
  },
});
// [end:define]
