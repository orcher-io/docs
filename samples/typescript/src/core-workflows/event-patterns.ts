// Uses of events.
import { Duration, task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

// [start:callback]
const openPayment = task({
  name: 'open_payment',
  execute: async (_ctx: TaskContext, reference: string): Promise<string> => {
    // Open the payment at your provider, with this reference.
    return `pay_${reference}`;
  },
});

const lookUpPayment = task({
  name: 'look_up_payment',
  execute: async (_ctx: TaskContext, paymentId: string): Promise<boolean> => {
    // Ask the provider if this payment was paid.
    console.log(`no webhook for ${paymentId}`);
    return false;
  },
});

export const collectPayment = workflow({
  name: 'collect_payment',
  run: async (ctx: WorkflowContext, _orderId: string): Promise<string> => {
    // The provider puts the reference in its webhook, so your handler knows
    // which workflow to send the event to.
    const paymentId = await ctx.executeTask(openPayment, ctx.workflowId());

    let paid = await ctx.waitForEventWithTimeout<boolean>(
      'payment_settled',
      Duration.fromMinutes(15),
    );
    if (paid === null) {
      // No webhook came. That doesn't mean that nobody paid, so ask.
      paid = await ctx.executeTask(lookUpPayment, paymentId);
    }
    return paid ? 'paid' : 'not paid';
  },
});
// [end:callback]

// [start:control]
const importBatch = task({
  name: 'import_batch',
  execute: async (_ctx: TaskContext, batch: number): Promise<void> => {
    console.log(`importing batch ${batch}`);
  },
});

export const importAll = workflow({
  name: 'import_all',
  run: async (ctx: WorkflowContext, batches: number): Promise<string> => {
    for (let batch = 0; batch < batches; batch++) {
      const control = await ctx.waitForEventWithTimeout<string>('control', Duration.fromMilliseconds(100));
      if (control === 'pause') {
        while ((await ctx.waitForEvent<string>('control')) !== 'resume');
      }

      await ctx.executeTask(importBatch, batch);
    }
    return `${batches} batches imported`;
  },
});
// [end:control]
