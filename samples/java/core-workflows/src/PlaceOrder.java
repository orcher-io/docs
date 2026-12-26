// The sample for content/guides/core/error-handling/error-codes.mdx.
package shop;

import io.orcher.Client;
import io.orcher.ErrorCode;
import io.orcher.StartWorkflowOptions;
import io.orcher.WorkflowException;
import shop.ProcessOrder.Order;

public class PlaceOrder {
    // [start:start]
    static String placeOrder(Client client, Order order) {
        var options = StartWorkflowOptions.taskQueue("orders").workflowId("order-" + order.id());
        try {
            client.startWorkflow(ProcessOrder::processOrder, order, options);
            return "order placed";
        } catch (WorkflowException e) {
            if (e.code() == ErrorCode.WORKFLOW_ALREADY_EXISTS) {
                return "order already placed";
            }
            throw e;
        }
    }
    // [end:start]
}
