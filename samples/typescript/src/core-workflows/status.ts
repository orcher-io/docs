// Looking at a workflow from outside.
// [start:status]
import { WorkflowStatus, type Client } from '@orcher/sdk';

export async function showOrder(client: Client, workflowId: string): Promise<void> {
  const handle = client.getWorkflowHandle({ workflowId });
  const run = await handle.describe();

  console.log(`status: ${run.status}`);
  if (run.status === WorkflowStatus.Running) {
    console.log(`waiting for: ${run.pendingTasks} tasks, ${run.pendingTimers} timers`);
  }
}
// [end:status]
