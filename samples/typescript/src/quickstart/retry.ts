// Step 5 of the quickstart: the task `ship` fails twice, and is retried.
import { Task, Tasks, type TaskContext } from '@orcher/sdk';

@Tasks()
export class RetriedOrderTasks {
  // [start:ship]
  @Task()
  async ship(ctx: TaskContext, orderId: string): Promise<string> {
    if (ctx.attempt() < 3) {
      console.log(`attempt ${ctx.attempt()} to ship ${orderId} failed`);
      throw new Error("the carrier doesn't answer");
    }
    console.log(`shipped ${orderId}`);
    return `shipped ${orderId}`;
  }
  // [end:ship]
}
