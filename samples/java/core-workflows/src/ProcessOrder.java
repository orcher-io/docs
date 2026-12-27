// The samples for content/guides/core/workflows/getting-started.mdx.
package shop;

import io.orcher.Client;
import io.orcher.StartWorkflowOptions;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

// [start:define]
public class ProcessOrder {
    public record Order(String id, String email) {}

    @Task(retry = 3)
    static String chargeCard(TaskContext ctx, Order order) {
        // Call your payment provider here.
        return "ch_" + order.id();
    }

    @Task(retry = 3)
    static void sendReceipt(TaskContext ctx, Order order) {
        // Send the email here.
        System.out.println("receipt sent to " + order.email());
    }

    @Workflow
    static String processOrder(WorkflowContext ctx, Order order) {
        String chargeId = ctx.executeTask(ProcessOrder::chargeCard, order).await();

        // If the worker crashes here, the card isn't charged again.
        ctx.executeTask(ProcessOrder::sendReceipt, order).await();
        return chargeId;
    }
    // [end:define]

    // [start:start]
    static void startOrder(Client client) {
        var handle =
                client.startWorkflow(
                        ProcessOrder::processOrder,
                        new Order("42", "maria@example.com"),
                        StartWorkflowOptions.taskQueue("orders").workflowId("order-42"));

        System.out.println("charged: " + handle.result());
    }

    // [end:start]
    // [start:define]
}
// [end:define]
