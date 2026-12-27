// Many tasks at once: content/guides/patterns/fan-out-fan-in/index.mdx.
import {
  ExecutionErrorCode,
  WorkflowError,
  task,
  workflow,
  type TaskContext,
  type WorkflowContext,
} from '@orcher/sdk';

export const listCustomers = task({
  name: 'list_customers',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, _month: string): Promise<string[]> => {
    // Read the IDs of the customers to bill from your database.
    return ['maria', 'daniel', 'sofia', 'kim', 'no-money'];
  },
});

export const createInvoice = task({
  name: 'create_invoice',
  retryPolicy: { maxAttempts: 10 },
  execute: async (
    _ctx: TaskContext,
    account: { customer: string; month: string }
  ): Promise<string> => {
    // Add up what the customer used, and save the invoice under this ID.
    // A second try finds the invoice and leaves it as it is.
    return `${account.month}-${account.customer}`;
  },
});

export const payInvoice = task({
  name: 'pay_invoice',
  retryPolicy: { maxAttempts: 5 },
  execute: async (_ctx: TaskContext, invoiceId: string): Promise<void> => {
    // Charge the card. Send the invoice ID along, so that nobody pays twice.
    if (invoiceId.endsWith('no-money')) {
      throw new Error('card declined');
    }
    console.log(`${invoiceId} paid`);
  },
});

export const tellFinance = task({
  name: 'tell_finance',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, text: string): Promise<void> => {
    // Send an email to the finance team.
    console.log(text);
  },
});

// [start:billing]
export const monthEndBilling = workflow({
  name: 'month_end_billing',
  run: async (ctx: WorkflowContext, month: string): Promise<string[]> => {
    const customers = await ctx.executeTask(listCustomers, month);

    // 1. Fan out: make every invoice at once. Fan in: wait for all of them.
    const invoices = await Promise.all(
      customers.map((customer) => ctx.executeTask(createInvoice, { customer, month }))
    );

    // 2. Nobody is charged until the finance team has looked at the invoices.
    await ctx.executeTask(tellFinance, `${month}: ${invoices.length} invoices are ready`);
    await ctx.waitForEvent<string>('approved');

    // 3. Fan out again: charge every customer at once.
    const unpaid: string[] = [];
    const pay = async (invoice: string): Promise<void> => {
      try {
        await ctx.executeTask(payInvoice, invoice);
      } catch (err) {
        // A customer who can't pay doesn't stop the others.
        if (err instanceof WorkflowError && err.code === ExecutionErrorCode.TASK_EXECUTION_FAILED) {
          unpaid.push(invoice);
        } else {
          throw err;
        }
      }
    };
    await Promise.all(invoices.map(pay));

    await ctx.executeTask(tellFinance, `${month}: unpaid ${unpaid.join(', ')}`);
    return unpaid;
  },
});
// [end:billing]
