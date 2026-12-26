// Undoing finished steps: content/guides/patterns/saga/index.mdx.
import { Saga, task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

interface MarketOrder {
  id: string;
  sellers: string[];
}

/** What one seller sends for an order. */
interface Parcel {
  orderId: string;
  seller: string;
}

export const holdPayment = task({
  name: 'hold_payment',
  retryPolicy: { maxAttempts: 5 },
  execute: async (_ctx: TaskContext, orderId: string): Promise<void> => {
    // Ask the bank to set the money aside, with the order ID as the reference.
    console.log(`${orderId}: payment held`);
  },
});

export const capturePayment = task({
  name: 'capture_payment',
  retryPolicy: { maxAttempts: 5 },
  execute: async (_ctx: TaskContext, orderId: string): Promise<void> => {
    // Take the money that is on hold.
    console.log(`${orderId}: payment taken`);
  },
});

export const cancelPayment = task({
  name: 'cancel_payment',
  retryPolicy: { maxAttempts: 20 },
  execute: async (_ctx: TaskContext, orderId: string): Promise<void> => {
    // Look up the payment by order ID. Release the hold, or refund the money
    // if it was taken. If there is no payment, that's fine.
    console.log(`${orderId}: payment cancelled`);
  },
});

// [start:stock]
export const reserveStock = task({
  name: 'reserve_stock',
  retryPolicy: { maxAttempts: 5 },
  execute: async (_ctx: TaskContext, parcel: Parcel): Promise<void> => {
    // Ask the seller to reserve the items, and send the order ID along.
    if (parcel.seller === 'sold-out') {
      throw new Error('sold out');
    }
    console.log(`${parcel.orderId}: stock reserved at ${parcel.seller}`);
  },
});

export const releaseStock = task({
  name: 'release_stock',
  retryPolicy: { maxAttempts: 20 },
  execute: async (_ctx: TaskContext, parcel: Parcel): Promise<void> => {
    // Release by order ID. If nothing is reserved, that's fine.
    console.log(`${parcel.orderId}: stock released at ${parcel.seller}`);
  },
});
// [end:stock]

export const bookCourier = task({
  name: 'book_courier',
  retryPolicy: { maxAttempts: 5 },
  execute: async (_ctx: TaskContext, parcel: Parcel): Promise<void> => {
    console.log(`${parcel.orderId}: courier booked for ${parcel.seller}`);
  },
});

export const cancelCourier = task({
  name: 'cancel_courier',
  retryPolicy: { maxAttempts: 20 },
  execute: async (_ctx: TaskContext, parcel: Parcel): Promise<void> => {
    console.log(`${parcel.orderId}: courier cancelled for ${parcel.seller}`);
  },
});

// [start:saga]
export const marketplaceOrder = workflow({
  name: 'marketplace_order',
  run: async (ctx: WorkflowContext, order: MarketOrder): Promise<string> => {
    const saga = new Saga();
    try {
      // 1. Set the money aside. First say how to undo the step, then do it.
      saga.addCompensation(() => ctx.executeTask(cancelPayment, order.id));
      await ctx.executeTask(holdPayment, order.id);

      // 2. Every seller reserves the items, and gets a courier.
      for (const seller of order.sellers) {
        const parcel = { orderId: order.id, seller };
        saga.addCompensation(() => ctx.executeTask(releaseStock, parcel));
        await ctx.executeTask(reserveStock, parcel);

        saga.addCompensation(() => ctx.executeTask(cancelCourier, parcel));
        await ctx.executeTask(bookCourier, parcel);
      }

      // 3. Everything is in place. Take the money.
      await ctx.executeTask(capturePayment, order.id);
      saga.commit();
      return 'ordered';
    } catch (error) {
      // A step failed for good. Undo the ones before it, newest first.
      await saga.compensate();
      throw error;
    }
  },
});
// [end:saga]
