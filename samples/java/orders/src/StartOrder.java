// [start:client]
package shop;

import io.orcher.Client;
import io.orcher.StartWorkflowOptions;

public class StartOrder {
    public static void main(String[] args) {
        try (var client = Client.connect("http://localhost:50051")) {
            var handle =
                    client.startWorkflow(
                            Orders::processOrder,
                            new Orders.Order("42", 1999),
                            StartWorkflowOptions.taskQueue("orders").workflowId("order-42"));
            String chargeId = handle.result(); // a String, as processOrder returns
            System.out.println("charged: " + chargeId);
        }
    }
}
// [end:client]
