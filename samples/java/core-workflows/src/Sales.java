// The samples for content/guides/core/events/sending-events.mdx.
package shop;

import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

public class Sales {
    // [start:child]
    @Task
    static String chargeOrder(TaskContext ctx, String orderId) {
        return "ch_" + orderId;
    }

    @Workflow
    static String prepareOrder(WorkflowContext ctx, String orderId) {
        // Reserve the stock here, then hold the parcel until the money is in.
        String chargeId = ctx.waitForEvent("paid", String.class);
        return orderId + " sent, paid with " + chargeId;
    }

    @Workflow
    static String sellOrder(WorkflowContext ctx, String orderId) {
        // Starting the child doesn't wait for it, so both go on side by side.
        var child = ctx.startChildWorkflow(Sales::prepareOrder, orderId).handle();

        String chargeId = ctx.executeTask(Sales::chargeOrder, orderId).await();
        child.sendEvent("paid", chargeId);

        return child.result();
    }
    // [end:child]
}
