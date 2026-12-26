// Code outside a workflow: serving actors, shown in content/guides/core/actors.
import { Worker } from '@orcher/sdk';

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
