// Telling errors apart by code: content/guides/core/error-handling/error-codes.mdx.

import type { Order } from './order';

// [start:start]
import { type Client, ExecutionErrorCode, OrcherError } from '@orcher/sdk';

export async function placeOrder(client: Client, order: Order): Promise<string> {
  try {
    await client.startWorkflow({
      workflowType: 'process_order',
      workflowId: `order-${order.orderId}`,
      taskQueue: 'orders',
      args: [order],
    });
  } catch (error) {
    if (
      error instanceof OrcherError &&
      error.code === ExecutionErrorCode.WORKFLOW_ALREADY_EXISTS
    ) {
      return 'order already placed';
    }
    throw error;
  }
  return 'order placed';
}
// [end:start]
