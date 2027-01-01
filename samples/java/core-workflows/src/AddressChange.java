// An update that can be refused: content/guides/core/state-management/index.mdx.
package shop;

import io.orcher.Client;
import io.orcher.ClientException;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Update;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

public class AddressChange {
    // [start:workflow]
    public record Shipment(String order_id, String address) {}

    interface Updates {
        @Update(name = "change_address")
        String changeAddress(WorkflowContext ctx, String address);
    }

    @Task(name = "hand_to_courier", retry = 10)
    static String handToCourier(TaskContext ctx, Shipment shipment) {
        // Print the label and hand the parcel over here.
        return shipment.order_id() + " goes to " + shipment.address();
    }

    @Workflow(name = "deliver_order")
    static String deliverOrder(WorkflowContext ctx, Shipment order) {
        var address = new AtomicReference<>(order.address());
        var isPacked = new AtomicBoolean();

        ctx.registerUpdateHandler(Updates::changeAddress, wanted -> {
            // Check first. An exception here refuses the update.
            if (isPacked.get()) {
                throw new IllegalStateException("the parcel is already packed");
            }
            if (wanted.isBlank()) {
                throw new IllegalArgumentException("an address is needed");
            }
            // Then change the state.
            address.set(wanted);
            return wanted;
        });

        // The event carries no data, so leave its type out.
        if (!ctx.waitForEventWithTimeout("packed", Duration.ofDays(2))) {
            return "not packed in time";
        }

        isPacked.set(true);
        var shipment = new Shipment(order.order_id(), address.get());
        return ctx.executeTask(AddressChange::handToCourier, shipment).await();
    }

    // [end:workflow]

    // [start:ask]
    /** Your website calls this when the customer changes the address. */
    static String changeAddress(Client client, String workflowId, String address) {
        var handle = client.getWorkflowHandle(String.class, workflowId);
        try {
            return "It now goes to " + handle.update(Updates::changeAddress, address);
        } catch (ClientException e) {
            // The workflow goes on as if nobody had asked.
            return "Not changed: " + e.getMessage();
        }
    }

    /** Your warehouse calls this. */
    static void parcelPacked(Client client, String workflowId) {
        client.getWorkflowHandle(String.class, workflowId).sendEvent("packed");
    }
    // [end:ask]
}
