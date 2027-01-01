// An update that can be refused: content/guides/core/state-management/index.mdx.
import {
  Duration,
  task,
  workflow,
  type Client,
  type TaskContext,
  type WorkflowContext,
} from '@orcher/sdk';

// [start:workflow]
interface Shipment {
  order_id: string;
  address: string;
}

export const handToCourier = task({
  name: 'hand_to_courier',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, shipment: Shipment): Promise<string> => {
    // Print the label and hand the parcel over here.
    return `${shipment.order_id} goes to ${shipment.address}`;
  },
});

export const deliverOrder = workflow({
  name: 'deliver_order',
  run: async (ctx: WorkflowContext, order: Shipment): Promise<string> => {
    let address = order.address;
    let isPacked = false;

    // The handler gets what the client sends.
    ctx.registerUpdateHandler('change_address', (wanted: string): string => {
      // Check first. An error here refuses the update.
      if (isPacked) throw new Error('the parcel is already packed');
      if (wanted.trim() === '') throw new Error('an address is needed');
      // Then change the state.
      address = wanted;
      return address;
    });

    const packed = await ctx.waitForEventWithTimeout<true>('packed', Duration.fromHours(48));
    if (packed === null) return 'not packed in time';

    isPacked = true;
    return ctx.executeTask(handToCourier, { order_id: order.order_id, address });
  },
});
// [end:workflow]

// [start:ask]
// Your website calls this when the customer changes the address.
export async function changeAddress(
  client: Client,
  workflowId: string,
  address: string
): Promise<string> {
  const handle = client.getWorkflowHandle(workflowId);
  try {
    return `It now goes to ${await handle.update<string>('change_address', address)}`;
  } catch (error) {
    // The workflow goes on as if nobody had asked.
    return `Not changed: ${(error as Error).message}`;
  }
}

// Your warehouse calls this. The value only says that it happened.
export async function parcelPacked(client: Client, workflowId: string): Promise<void> {
  await client.getWorkflowHandle(workflowId).sendEvent('packed', true);
}
// [end:ask]
