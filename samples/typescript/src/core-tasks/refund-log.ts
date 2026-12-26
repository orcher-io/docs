import { task, type TaskContext } from '@orcher/sdk';

// Stands in for the client of the payment service.
const payments = {
  async refund(cents: number, key: string, requestId: string): Promise<string> {
    console.log(`X-Request-Id: ${requestId}, refund ${cents} with key ${key}`);
    return `re_${key}`;
  },
};

// [start:log]
export const refundCustomer = task({
  name: 'refund_customer',
  retryPolicy: { maxAttempts: 5 },
  execute: async (ctx: TaskContext, item: { orderId: string; cents: number }): Promise<string> => {
    // This logger adds workflowId, runId, taskId, taskType and attempt to each line.
    const log = ctx.logger();
    log.info('asking for the refund', { cents: item.cents });

    // The payment service gets the workflow ID too, and logs it.
    const refundId = await payments.refund(item.cents, `refund-${item.orderId}`, ctx.workflowId());

    log.info('refund accepted', { refundId });
    return refundId;
  },
});
// [end:log]
