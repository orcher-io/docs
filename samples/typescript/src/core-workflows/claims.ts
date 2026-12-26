// One insurance claim, three kinds of machines: content/guides/operations/queue/index.mdx.
import { Worker, task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

type ClaimPayment = { claimId: string; cents: number };

export const readPhotos = task({
  name: 'read_photos',
  retryPolicy: { maxAttempts: 5 },
  execute: async (_ctx: TaskContext, claimId: string): Promise<number> => {
    // Run your model on the photos here.
    console.log(`${claimId}: photos read`);
    return 120_000;
  },
});

export const sendPayment = task({
  name: 'send_payment',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, payment: ClaimPayment): Promise<void> => {
    // Call the bank here, with the claim ID as the idempotency key.
    console.log(`${payment.claimId}: paid ${payment.cents}`);
  },
});

export const writeLetter = task({
  name: 'write_letter',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, claimId: string): Promise<void> => {
    console.log(`${claimId}: letter sent`);
  },
});

// [start:claim]
export const settleClaim = workflow({
  name: 'settle_claim',
  run: async (ctx: WorkflowContext, claimId: string): Promise<void> => {
    // 1. Machines with a graphics card look at the photos.
    const cents = await ctx
      .executeChildWorkflow<number>('estimate_damage', claimId)
      .taskQueue('gpu');

    // 2. Only the machines in the payments network can reach the bank.
    await ctx.executeChildWorkflow('pay_claim', { claimId, cents }).taskQueue('payments');

    // 3. A task runs on the queue of its own workflow, here "claims".
    await ctx.executeTask(writeLetter, claimId);
  },
});

export const estimateDamage = workflow({
  name: 'estimate_damage',
  run: async (ctx: WorkflowContext, claimId: string): Promise<number> => {
    return await ctx.executeTask(readPhotos, claimId);
  },
});

export const payClaim = workflow({
  name: 'pay_claim',
  run: async (ctx: WorkflowContext, payment: ClaimPayment): Promise<void> => {
    await ctx.executeTask(sendPayment, payment);
  },
});
// [end:claim]

// [start:worker]
export async function runWorker(): Promise<void> {
  // The same program runs everywhere. Its settings say which work it takes.
  const worker = await Worker.builder()
    .serverUrl('http://localhost:50051')
    .namespace('default')
    .taskQueue(process.env.TASK_QUEUE ?? 'claims')
    .maxConcurrentTasks(Number(process.env.MAX_TASKS ?? 100))
    .build();
  await worker.run();
}
// [end:worker]
