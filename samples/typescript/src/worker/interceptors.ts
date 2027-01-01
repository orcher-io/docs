// Interceptors: the ready-made one for logs, and one of your own.
import { loggingInterceptor, Worker, type Interceptor } from '@orcher/sdk';

export async function logged(): Promise<Worker> {
  // [start:logging]
  const worker = await Worker.builder()
    .serverUrl('http://localhost:50051')
    .namespace('default')
    .taskQueue('orders')
    .interceptor(loggingInterceptor())
    .build();
  // [end:logging]
  return worker;
}

// [start:custom]
const slowTasks: Interceptor = {
  name: 'slow-tasks',
  async task(ctx, args, next) {
    const start = performance.now();
    try {
      return await next(ctx, args);
    } finally {
      const seconds = (performance.now() - start) / 1000;
      if (seconds > 10) {
        console.warn(`${ctx.taskType()} took ${seconds.toFixed(1)} s in ${ctx.workflowId()}`);
      }
    }
  },
};
// [end:custom]

export async function watched(): Promise<Worker> {
  return Worker.builder()
    .serverUrl('http://localhost:50051')
    .namespace('default')
    .taskQueue('orders')
    .interceptor(slowTasks)
    .build();
}
