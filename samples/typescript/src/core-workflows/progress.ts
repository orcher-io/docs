// A workflow that tells its progress.
import { task, workflow, type Client, type TaskContext, type WorkflowContext } from '@orcher/sdk';

// [start:workflow]
interface Progress {
  done: number;
  total: number;
}

export const importProduct = task({
  name: 'import_product',
  execute: async (_ctx: TaskContext, productId: string): Promise<void> => {
    // Fetch the product and save it here.
    console.log(`imported ${productId}`);
  },
});

export const importProducts = workflow({
  name: 'import_products',
  run: async (ctx: WorkflowContext, productIds: string[]): Promise<number> => {
    let done = 0;
    ctx.registerQueryHandler('progress', (): Progress => ({ done, total: productIds.length }));

    for (const productId of productIds) {
      await ctx.executeTask(importProduct, productId);
      done += 1;
    }
    return done;
  },
});
// [end:workflow]

// [start:ask]
export async function showProgress(client: Client, workflowId: string): Promise<void> {
  const handle = client.getWorkflowHandle({ workflowId });
  const progress = await handle.query<Progress>('progress');
  console.log(`${progress.done} of ${progress.total}`);
}
// [end:ask]
