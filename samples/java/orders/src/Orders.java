// [start:tasks]
package shop;

import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

public class Orders {
    public record Payment(String orderId, int amountCents) {}

    /** Tried at most five times. */
    @Task(retry = 5)
    static String chargePayment(TaskContext ctx, Payment payment) {
        // Call your payment provider here.
        return "ch_" + payment.orderId();
    }

    @Task
    static void sendReceipt(TaskContext ctx, String chargeId) {
        // Call your email provider here.
        System.out.println("receipt sent for " + chargeId);
    }
    // [end:tasks]

    // [start:definition]
    public record Order(String id, int amountCents) {}

    @Workflow
    static String processOrder(WorkflowContext ctx, Order order) {
        var payment = new Payment(order.id(), order.amountCents());
        String chargeId = ctx.executeTask(Orders::chargePayment, payment).await();
        ctx.executeTask(Orders::sendReceipt, chargeId).await();
        return chargeId;
    }
    // [end:definition]
    // [start:tasks]
}
// [end:tasks]
