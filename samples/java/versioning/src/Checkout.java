// A workflow changed with ctx.patched, and a worker that names its release:
// content/guides/core/journaling/versioning.mdx.
package shop;

import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Worker;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

public class Checkout {
    @Task
    static boolean checkFraud(TaskContext ctx, String orderId) {
        // Call your fraud service here.
        return !orderId.isEmpty();
    }

    @Task
    static String charge(TaskContext ctx, String orderId) {
        // Call your payment provider here.
        return "ch_" + orderId;
    }

    // [start:patched]
    @Workflow
    static String checkout(WorkflowContext ctx, String orderId) {
        // New: screen the order before charging it. Runs that were already
        // past this point when the change shipped keep the old path.
        if (ctx.patched("fraud-check")) {
            ctx.executeTask(Checkout::checkFraud, orderId).await();
        }
        return ctx.executeTask(Checkout::charge, orderId).await();
    }

    // [end:patched]

    // [start:release]
    static Worker released() {
        return Worker.builder().taskQueue("orders").versionId("v1.4.2-abc123").build();
    }
    // [end:release]
}
