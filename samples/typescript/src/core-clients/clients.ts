// Code outside a workflow: serving actors, shown in content/guides/core/actors.
import { Worker } from '@orcher/sdk';
// Code outside a workflow that drives one, shown in content/guides/core/ and patterns/parent-child/.
import { Client, Worker } from '@orcher/sdk';

// [start:start-parent]
export async function startParent(client: Client): Promise<void> {
  const order = {
    id: 'ord-123',
    customerId: 'cust-456',
    items: ['item-1', 'item-2'],
    total: 99.99,
  };

  const handle = await client.startWorkflow({
    workflowType: 'process_order',
    workflowId: 'ord-123',
    taskQueue: 'orders',
    args: [order],
  });
  console.log(`Order processing started: ${handle.workflowId}`);

  const result = await handle.result();
  console.log('Order result:', result);
}
// [end:start-parent]

// [start:tree]
/**
 * Prints the state of a parent and of the children it started. The caller
 * knows the children's ids because it chose them when it started them.
 */
export async function printTree(client: Client, parentId: string, childIds: string[]): Promise<void> {
  const parent = client.getWorkflowHandle(parentId);
  console.log(`${parentId}: ${await parent.status()}`);

  for (const childId of childIds) {
    const child = client.getWorkflowHandle(childId);
    console.log(`  ${childId}: ${await child.status()}`);
  }
}
// [end:tree]

export async function runWorker(): Promise<void> {
  // [start:actor-worker]
  const worker = await Worker.builder()
    .serverUrl('http://localhost:50051')
    .taskQueue('carts')
    // Importing a file registers its @Actor() classes.
    .autoDiscover({ patterns: ['./src/actors/**/*.ts'] })
    .build();

  await worker.run();
  // [end:actor-worker]
}
