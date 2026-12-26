// Following a shipment by its updates: content/guides/use-cases/event-driven/index.mdx.
import {
  Duration,
  task,
  workflow,
  type Client,
  type TaskContext,
  type WorkflowContext,
} from '@orcher/sdk';

export const askCarrier = task({
  name: 'ask_carrier',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, shipmentId: string): Promise<void> => {
    // Open a case with the carrier: where is this box?
    console.log(`${shipmentId}: asked the carrier`);
  },
});

export const sendCustomsPapers = task({
  name: 'send_customs_papers',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, shipmentId: string): Promise<void> => {
    // Send the permits for this shipment to the customs office.
    console.log(`${shipmentId}: sent the papers to customs`);
  },
});

export const sendNewBox = task({
  name: 'send_new_box',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, shipmentId: string): Promise<void> => {
    // Order a new box. Send the shipment ID along, so that a second try
    // doesn't order two.
    console.log(`${shipmentId}: ordered a new box`);
  },
});

export const releaseVaccines = task({
  name: 'release_vaccines',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, shipmentId: string): Promise<void> => {
    // Tell the hospital that these vaccines are safe to use.
    console.log(`${shipmentId}: safe to use`);
  },
});

// [start:track]
export interface Update {
  id: string;
  kind: string;
}

export const trackShipment = workflow({
  name: 'track_shipment',
  run: async (ctx: WorkflowContext, shipmentId: string): Promise<string> => {
    const halfADay = Duration.fromHours(12);
    const seen = new Set<string>();
    let silent = 0;

    while (silent < 3) {
      const update = await ctx.waitForEventWithTimeout<Update>('update', halfADay);

      // Nothing for half a day: ask where the box is, and go on waiting.
      if (update === null) {
        silent += 1;
        await ctx.executeTask(askCarrier, shipmentId);
        continue;
      }
      silent = 0;

      // The same update can come twice. Skip the second one.
      if (seen.has(update.id)) continue;
      seen.add(update.id);

      if (update.kind === 'held_at_customs') {
        await ctx.executeTask(sendCustomsPapers, shipmentId);
      } else if (update.kind === 'too_warm') {
        await ctx.executeTask(sendNewBox, shipmentId);
        return 'spoiled';
      } else if (update.kind === 'delivered') {
        await ctx.executeTask(releaseVaccines, shipmentId);
        return 'delivered';
      }
      // Other updates only show that the box is on its way.
    }

    await ctx.executeTask(sendNewBox, shipmentId);
    return 'lost';
  },
});
// [end:track]

// [start:receive]
/** Your web server calls this for every message from the carrier or the box. */
export async function receiveUpdate(
  client: Client,
  shipmentId: string,
  update: Update,
): Promise<void> {
  const handle = client.getWorkflowHandle({ workflowId: shipmentId });
  await handle.sendEvent('update', update);
}
// [end:receive]

export const holdTransfer = task({
  name: 'hold_transfer',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, transferId: string): Promise<void> => {
    // Tell the payment system to keep this money back.
    console.log(`${transferId}: held`);
  },
});

export const warnCustomer = task({
  name: 'warn_customer',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, account: string): Promise<void> => {
    // Call the number that was on file before the password changed.
    console.log(`${account}: warned the customer`);
  },
});

// [start:watch]
export interface Transfer {
  id: string;
  amount: number;
}

/** Your website starts this when the password of an account changes. */
export const watchAccount = workflow({
  name: 'watch_account',
  run: async (ctx: WorkflowContext, account: string): Promise<string> => {
    const hour = Duration.fromHours(1);
    while (true) {
      const transfer = await ctx.waitForEventWithTimeout<Transfer>('transfer', hour);

      // An hour without a transfer: nothing to worry about.
      if (transfer === null) return 'fine';

      if (transfer.amount > 5000) {
        await ctx.executeTask(holdTransfer, transfer.id);
        await ctx.executeTask(warnCustomer, account);
        return 'held';
      }
    }
  },
});
// [end:watch]
