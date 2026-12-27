// Starting the first workflow.
// [start:start]
import { Client } from '@orcher/sdk';

async function main(): Promise<void> {
  const client = new Client({ serverUrl: 'http://localhost:50051', namespace: 'default' });
  await client.connect();

  const handle = await client.startWorkflow<string>({
    workflowType: 'process_order',
    workflowId: 'order-42',
    taskQueue: 'orders',
    args: [{ orderId: '42', email: 'maria@example.com' }],
  });

  console.log(`charged: ${await handle.result()}`);
  client.close();
}

void main();
// [end:start]
