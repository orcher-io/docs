// The worker of a food delivery company: content/guides/operations/workers/creating-a-worker.mdx.
package shop;

import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Worker;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

public class Meals {
    @Task(retry = 5)
    static void payMeal(TaskContext ctx, String orderId) {
        // Call your payment provider here, with the order ID as the idempotency key.
        System.out.println(orderId + ": meal paid");
    }

    @Task(retry = 10)
    static void tellRestaurant(TaskContext ctx, String orderId) {
        System.out.println(orderId + ": restaurant told");
    }

    @Task(retry = 10)
    static void sendCourier(TaskContext ctx, String orderId) {
        System.out.println(orderId + ": courier sent");
    }

    // [start:worker]
    @Workflow(name = "deliver_meal")
    static void deliverMeal(WorkflowContext ctx, String orderId) {
        ctx.executeTask(Meals::payMeal, orderId).await();
        ctx.executeTask(Meals::tellRestaurant, orderId).await();
        ctx.executeTask(Meals::sendCourier, orderId).await();
    }

    static void runMealWorker() {
        var worker =
                Worker.builder()
                        .serverUrl(
                                System.getenv()
                                        .getOrDefault("ORCHER_SERVER_URL", "http://localhost:50051"))
                        .taskQueue("meals")
                        .build();

        // Take work until this program is asked to stop.
        // Then finish the work in hand first.
        worker.run();
    }
    // [end:worker]
}
