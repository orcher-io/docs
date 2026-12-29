// Step 5 of the quickstart: the task ship fails twice, and is retried.
package shop;

import io.orcher.Task;
import io.orcher.TaskContext;

public class RetriedOrders {
    // [start:ship]
    @Task
    static String ship(TaskContext ctx, String orderId) {
        if (ctx.attempt() < 3) {
            System.out.println("attempt " + ctx.attempt() + " to ship " + orderId + " failed");
            throw new IllegalStateException("the carrier doesn't answer");
        }
        System.out.println("shipped " + orderId);
        return "shipped " + orderId;
    }
    // [end:ship]
}
