// The samples for content/guides/core/events/patterns.mdx.
package shop;

import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

import java.time.Duration;

public class EventPatterns {
    // [start:callback]
    @Task
    static String openPayment(TaskContext ctx, String reference) {
        // Open the payment at your provider, with this reference.
        return "pay_" + reference;
    }

    @Task
    static boolean lookUpPayment(TaskContext ctx, String paymentId) {
        // Ask the provider if this payment was paid.
        System.out.println("no webhook for " + paymentId);
        return false;
    }

    @Workflow
    static String collectPayment(WorkflowContext ctx, String orderId) {
        // The provider puts the reference in its webhook, so your handler knows
        // which workflow to send the event to.
        String paymentId = ctx.executeTask(EventPatterns::openPayment, ctx.workflowId()).await();

        var answer =
                ctx.waitForEventWithTimeout(
                        "payment_settled", Boolean.class, Duration.ofMinutes(15));
        // No webhook doesn't mean that nobody paid, so ask.
        boolean paid =
                answer.isPresent()
                        ? answer.get()
                        : ctx.executeTask(EventPatterns::lookUpPayment, paymentId).await();
        return paid ? "paid" : "not paid";
    }

    // [end:callback]

    // [start:control]
    @Task
    static void importBatch(TaskContext ctx, int batch) {
        System.out.println("importing batch " + batch);
    }

    @Workflow
    static String importAll(WorkflowContext ctx, int batches) {
        for (int batch = 0; batch < batches; batch++) {
            var control =
                    ctx.waitForEventWithTimeout("control", String.class, Duration.ofMillis(100));
            boolean paused = control.filter("pause"::equals).isPresent();
            while (paused) {
                paused = !ctx.waitForEvent("control", String.class).equals("resume");
            }

            ctx.executeTask(EventPatterns::importBatch, batch).await();
        }
        return batches + " batches imported";
    }
    // [end:control]
}
