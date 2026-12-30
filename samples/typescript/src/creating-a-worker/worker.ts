// The worker of a food delivery company: content/guides/operations/workers/creating-a-worker.mdx.
// [start:worker]
import { Worker, task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

// [end:worker]
export const payMeal = task({
  name: 'pay_meal',
  retryPolicy: { maxAttempts: 5 },
  execute: async (_ctx: TaskContext, orderId: string): Promise<void> => {
    // Call your payment provider here, with the order ID as the idempotency key.
    console.log(`${orderId}: meal paid`);
  },
});

export const tellRestaurant = task({
  name: 'tell_restaurant',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, orderId: string): Promise<void> => {
    console.log(`${orderId}: restaurant told`);
  },
});

export const sendCourier = task({
  name: 'send_courier',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, orderId: string): Promise<void> => {
    console.log(`${orderId}: courier sent`);
  },
});

// [start:worker]
export const deliverMeal = workflow({
  name: 'deliver_meal',
  run: async (ctx: WorkflowContext, orderId: string): Promise<void> => {
    await ctx.executeTask(payMeal, orderId);
    await ctx.executeTask(tellRestaurant, orderId);
    await ctx.executeTask(sendCourier, orderId);
  },
});

export async function runMealWorker(): Promise<void> {
  const worker = await Worker.builder()
    .serverUrl(process.env.ORCHER_SERVER_URL ?? 'http://localhost:50051')
    .namespace('default')
    .taskQueue('meals')
    .build();

  // When this program is asked to stop, finish the work in hand first.
  process.once('SIGTERM', () => void worker.shutdown());

  // Take work until then.
  await worker.run();
}
// [end:worker]
