// The code that content/guides/sdk/java/testing.mdx tests.
package shop;

import io.orcher.Actor;
import io.orcher.ActorContext;
import io.orcher.ApplicationException;
import io.orcher.Operation;
import io.orcher.Query;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.TaskFailedException;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

import java.time.Duration;

// [start:workflow]
public class Refunds {
    public record Refund(String orderId, int amountCents) {}

    @Task(retry = 3)
    static String sendRefund(TaskContext ctx, Refund refund) {
        if (refund.amountCents() <= 0) {
            throw ApplicationException.nonRetryable(
                    "InvalidAmount", "the amount must be above zero");
        }
        ctx.heartbeat("sending");
        return "re_" + refund.orderId();
    }

    @Query
    static String getStatus(WorkflowContext ctx) {
        return ctx.getState("status", String.class).orElse("new");
    }

    @Workflow
    static String refundOrder(WorkflowContext ctx, Refund refund) {
        if (refund.amountCents() > 10_000) {
            ctx.setState("status", "waiting for approval");
            var approved =
                    ctx.waitForEventWithTimeout("approved", Boolean.class, Duration.ofDays(3));
            if (!approved.orElse(false)) {
                return "refused";
            }
        }
        try {
            return ctx.executeTask(Refunds::sendRefund, refund).await();
        } catch (TaskFailedException e) {
            return "by hand";
        }
    }

    // [end:workflow]

    @Actor
    static class Counter {
        @Operation
        int increment(ActorContext ctx, int by) {
            int n = ctx.state().get("n", Integer.class).orElse(0) + by;
            ctx.state().set("n", n);
            return n;
        }
    }
    // [start:workflow]
}
// [end:workflow]
