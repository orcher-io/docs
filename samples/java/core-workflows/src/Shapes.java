// The samples for content/guides/core/workflows/patterns.mdx.
package shop;

import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.TaskFailedException;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

public class Shapes {
    @Task
    static String takePayment(TaskContext ctx, String orderId) {
        System.out.println("takePayment " + orderId);
        return "pay_" + orderId;
    }

    @Task
    static String shipOrder(TaskContext ctx, String reference) {
        System.out.println("shipOrder " + reference);
        return "track_" + reference;
    }

    @Task
    static boolean checkStock(TaskContext ctx, String orderId) {
        System.out.println("checkStock " + orderId);
        return !orderId.startsWith("none");
    }

    @Task
    static boolean checkAddress(TaskContext ctx, String orderId) {
        System.out.println("checkAddress " + orderId);
        return true;
    }

    @Task
    static void tellCustomer(TaskContext ctx, String message) {
        System.out.println("tellCustomer " + message);
    }

    // [start:sequence]
    @Workflow
    static String payThenShip(WorkflowContext ctx, String orderId) {
        String paymentId = ctx.executeTask(Shapes::takePayment, orderId).await();
        return ctx.executeTask(Shapes::shipOrder, paymentId).await();
    }

    // [end:sequence]

    // [start:parallel]
    @Workflow
    static boolean checkOrder(WorkflowContext ctx, String orderId) {
        // Both tasks start now. await waits for one of them.
        var stock = ctx.executeTask(Shapes::checkStock, orderId);
        var address = ctx.executeTask(Shapes::checkAddress, orderId);

        boolean inStock = stock.await();
        boolean addressOk = address.await();
        return inStock && addressOk;
    }

    // [end:parallel]

    // [start:branch]
    @Workflow
    static String shipIfInStock(WorkflowContext ctx, String orderId) {
        if (ctx.executeTask(Shapes::checkStock, orderId).await()) {
            return ctx.executeTask(Shapes::shipOrder, orderId).await();
        }
        ctx.executeTask(Shapes::tellCustomer, orderId + " is delayed").await();
        return "delayed";
    }

    // [end:branch]

    // [start:loop]
    @Workflow
    static List<String> shipAll(WorkflowContext ctx, List<String> orderIds) {
        var shipped = new ArrayList<String>();
        for (String orderId : orderIds) {
            // The next order waits until this one is done.
            shipped.add(ctx.executeTask(Shapes::shipOrder, orderId).await());
        }
        return shipped;
    }

    // [end:loop]

    // [start:failure]
    @Task(retry = 3)
    static String chargeSavedCard(TaskContext ctx, String orderId) {
        // Call your payment provider here.
        throw new IllegalStateException("no card for " + orderId);
    }

    @Workflow
    static String chargeOrAsk(WorkflowContext ctx, String orderId) {
        try {
            return ctx.executeTask(Shapes::chargeSavedCard, orderId).await();
        } catch (TaskFailedException e) {
            // All three attempts failed.
            ctx.executeTask(Shapes::tellCustomer, "please pay for " + orderId).await();
            return "asked for another card";
        }
    }

    // [end:failure]

    // Shown in content/guides/core/workflows/best-practices.mdx.

    // [start:wait]
    @Workflow
    static String refundIfApproved(WorkflowContext ctx, String orderId) {
        var approved =
                ctx.waitForEventWithTimeout("refund_approved", Boolean.class, Duration.ofDays(3));
        if (approved.isEmpty()) {
            // Nobody answered in three days.
            String message = "your refund for " + orderId + " is delayed";
            ctx.executeTask(Shapes::tellCustomer, message).await();
            return "no answer";
        }
        return approved.get() ? "refunded" : "declined";
    }
    // [end:wait]
}
