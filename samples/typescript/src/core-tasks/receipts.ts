// A task whose logic is a plain function.
// [start:define]
import { task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

export interface Payment {
  name: string;
  cents: number;
}

// The logic: an ordinary function that needs nothing from Orcher.
export function receiptText(name: string, cents: number): string {
  return `Thanks, ${name}. You paid $${(cents / 100).toFixed(2)}.`;
}

export const sendReceipt = task({
  name: 'send_receipt',
  execute: async (_ctx: TaskContext, payment: Payment): Promise<string> => {
    const text = receiptText(payment.name, payment.cents);
    // Send the text here, and return the message's ID.
    console.log(text);
    return 'msg_1';
  },
});

export const finishOrder = workflow({
  name: 'finish_order',
  run: async (ctx: WorkflowContext, payment: Payment): Promise<string> => {
    const messageId = await ctx.executeTask(sendReceipt, payment);
    return `done, ${messageId}`;
  },
});
// [end:define]
