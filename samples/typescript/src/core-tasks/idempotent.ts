// Tasks that are safe to run more than once.
import { task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

// Stands in for a payment provider's client.
const provider = {
  async charge(cents: number, key: string): Promise<string> {
    console.log(`charge ${cents} with key ${key}`);
    return `ch_${key}`;
  },
  async findPayout(reference: string): Promise<string | undefined> {
    console.log(`look up ${reference}`);
    return undefined;
  },
  async payOut(cents: number, reference: string): Promise<string> {
    console.log(`pay out ${cents} for ${reference}`);
    return `po_${reference}`;
  },
};

// [start:key]
export const chargeOrder = task({
  name: 'charge_order',
  retryPolicy: { maxAttempts: 5 },
  execute: async (_ctx: TaskContext, order: { id: string; cents: number }): Promise<string> => {
    // The same on every attempt, because it comes from the order.
    const key = `order-${order.id}`;
    return provider.charge(order.cents, key);
  },
});
// [end:key]

// [start:workflow-key]
export const chargeOnce = task({
  name: 'charge_once',
  retryPolicy: { maxAttempts: 5 },
  execute: async (_ctx: TaskContext, input: { key: string; cents: number }): Promise<string> =>
    provider.charge(input.cents, input.key),
});

export const donate = workflow({
  name: 'donate',
  run: async (ctx: WorkflowContext, cents: number): Promise<string> => {
    // The same each time this workflow is replayed.
    const key = ctx.random.uuid();
    return ctx.executeTask(chargeOnce, { key, cents });
  },
});
// [end:workflow-key]

// [start:look-up]
export const paySeller = task({
  name: 'pay_seller',
  retryPolicy: { maxAttempts: 5 },
  execute: async (_ctx: TaskContext, invoice: { id: string; cents: number }): Promise<string> => {
    // An earlier attempt may have paid and then lost its worker.
    const payoutId = await provider.findPayout(invoice.id);
    if (payoutId !== undefined) {
      return payoutId;
    }
    return provider.payOut(invoice.cents, invoice.id);
  },
});
// [end:look-up]
