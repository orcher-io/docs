// The sample for content/guides/observability/logging.
package shop;

import io.orcher.Task;
import io.orcher.TaskContext;

public class Refunds {
    /** Stands in for the client of the payment service. */
    static class PaymentService {
        String refund(int cents, String key, String requestId) {
            System.out.printf("X-Request-Id: %s, refund %d with key %s%n", requestId, cents, key);
            return "re_" + key;
        }
    }

    static final PaymentService payments = new PaymentService();

    // [start:log]
    public record ReturnedItem(String orderId, int cents) {}

    static final System.Logger log = System.getLogger("refunds");

    @Task(retry = 5)
    static String refundCustomer(TaskContext ctx, ReturnedItem item) {
        String run = "workflow_id=%s run_id=%s attempt=%d"
                .formatted(ctx.workflowId(), ctx.runId(), ctx.attempt());
        log.log(System.Logger.Level.INFO, "asking for the refund, " + run);

        // The payment service gets the workflow ID too, and logs it.
        String refundId =
                payments.refund(item.cents(), "refund-" + item.orderId(), ctx.workflowId());

        log.log(System.Logger.Level.INFO, "refund accepted, refund_id=" + refundId + " " + run);
        return refundId;
    }
    // [end:log]
}
