// Many tasks at once: content/guides/patterns/fan-out-fan-in/index.mdx.
// [start:invoices]
import {
  ExecutionErrorCode,
  WorkflowError,
  task,
  workflow,
  type TaskContext,
  type WorkflowContext,
} from '@orcher/sdk';

export const sendInvoice = task({
  name: 'send_invoice',
  retryPolicy: { maxAttempts: 3 },
  execute: async (_ctx: TaskContext, customer: string): Promise<void> => {
    // Send the invoice here.
    if (!customer.includes('@')) {
      throw new Error(`${customer} is not an address`);
    }
  },
});

export const sendInvoices = workflow({
  name: 'send_invoices',
  run: async (ctx: WorkflowContext, customers: string[]): Promise<string[]> => {
    const failed: string[] = [];

    const send = async (customer: string): Promise<void> => {
      try {
        await ctx.executeTask(sendInvoice, customer);
      } catch (err) {
        if (err instanceof WorkflowError && err.code === ExecutionErrorCode.TASK_EXECUTION_FAILED) {
          failed.push(customer);
        } else {
          throw err;
        }
      }
    };

    // Fan out: start every task. Fan in: wait until all have ended.
    await Promise.all(customers.map(send));
    return failed;
  },
});
// [end:invoices]
