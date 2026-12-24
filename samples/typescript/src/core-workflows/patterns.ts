// The basic shapes of a workflow: in order, at once, a choice, a loop and a failure.
import { task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

const takePayment = task({
  name: 'take_payment',
  execute: async (_ctx: TaskContext, orderId: string): Promise<string> => {
    console.log(`take_payment ${orderId}`);
    return `pay_${orderId}`;
  },
});

const shipOrder = task({
  name: 'ship_order',
  execute: async (_ctx: TaskContext, reference: string): Promise<string> => {
    console.log(`ship_order ${reference}`);
    return `track_${reference}`;
  },
});

const checkStock = task({
  name: 'check_stock',
  execute: async (_ctx: TaskContext, orderId: string): Promise<boolean> => {
    console.log(`check_stock ${orderId}`);
    return !orderId.startsWith('none');
  },
});

const checkAddress = task({
  name: 'check_address',
  execute: async (_ctx: TaskContext, orderId: string): Promise<boolean> => {
    console.log(`check_address ${orderId}`);
    return true;
  },
});

const tellCustomer = task({
  name: 'tell_customer',
  execute: async (_ctx: TaskContext, message: string): Promise<void> => {
    console.log(`tell_customer ${message}`);
  },
});

// [start:sequence]
export const payThenShip = workflow({
  name: 'pay_then_ship',
  run: async (ctx: WorkflowContext, orderId: string): Promise<string> => {
    const paymentId = await ctx.executeTask(takePayment, orderId);
    const tracking = await ctx.executeTask(shipOrder, paymentId);
    return tracking;
  },
});
// [end:sequence]

// [start:parallel]
export const checkOrder = workflow({
  name: 'check_order',
  run: async (ctx: WorkflowContext, orderId: string): Promise<boolean> => {
    // Both tasks start now. This waits until both are done.
    const [inStock, addressOk] = await Promise.all([
      ctx.executeTask(checkStock, orderId),
      ctx.executeTask(checkAddress, orderId),
    ]);
    return inStock && addressOk;
  },
});
// [end:parallel]

// [start:branch]
export const shipIfInStock = workflow({
  name: 'ship_if_in_stock',
  run: async (ctx: WorkflowContext, orderId: string): Promise<string> => {
    const inStock = await ctx.executeTask(checkStock, orderId);
    if (inStock) {
      return ctx.executeTask(shipOrder, orderId);
    }
    await ctx.executeTask(tellCustomer, `${orderId} is delayed`);
    return 'delayed';
  },
});
// [end:branch]

// [start:loop]
export const shipAll = workflow({
  name: 'ship_all',
  run: async (ctx: WorkflowContext, orderIds: string[]): Promise<string[]> => {
    const shipped: string[] = [];
    for (const orderId of orderIds) {
      // The next order waits until this one is done.
      shipped.push(await ctx.executeTask(shipOrder, orderId));
    }
    return shipped;
  },
});
// [end:loop]

// [start:failure]
import { ExecutionErrorCode, WorkflowError } from '@orcher/sdk';

const chargeSavedCard = task({
  name: 'charge_saved_card',
  retryPolicy: { maxAttempts: 3 },
  execute: async (_ctx: TaskContext, orderId: string): Promise<string> => {
    // Call your payment provider here.
    throw new Error(`no card for ${orderId}`);
  },
});

export const chargeOrAsk = workflow({
  name: 'charge_or_ask',
  run: async (ctx: WorkflowContext, orderId: string): Promise<string> => {
    try {
      return await ctx.executeTask(chargeSavedCard, orderId);
    } catch (err) {
      if (err instanceof WorkflowError && err.code === ExecutionErrorCode.TASK_EXECUTION_FAILED) {
        // All three attempts failed.
        await ctx.executeTask(tellCustomer, `please pay for ${orderId}`);
        return 'asked for another card';
      }
      throw err;
    }
  },
});
// [end:failure]

// [start:wait]
import { Duration } from '@orcher/sdk';

export const refundIfApproved = workflow({
  name: 'refund_if_approved',
  run: async (ctx: WorkflowContext, orderId: string): Promise<string> => {
    const approved = await ctx.waitForEventWithTimeout<boolean>(
      'refund_approved',
      Duration.fromHours(72),
    );
    if (approved === null) {
      // Nobody answered in three days.
      await ctx.executeTask(tellCustomer, `your refund for ${orderId} is delayed`);
      return 'no answer';
    }
    return approved ? 'refunded' : 'declined';
  },
});
// [end:wait]
