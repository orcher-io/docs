// Following a shipment by its updates: content/guides/use-cases/event-driven/index.mdx.
package shop;

import io.orcher.Client;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;
import java.time.Duration;
import java.util.HashSet;

public class Shipments {
    @Task(retry = 10)
    static void askCarrier(TaskContext ctx, String shipmentId) {
        // Open a case with the carrier: where is this box?
        System.out.println(shipmentId + ": asked the carrier");
    }

    @Task(retry = 10)
    static void sendCustomsPapers(TaskContext ctx, String shipmentId) {
        // Send the permits for this shipment to the customs office.
        System.out.println(shipmentId + ": sent the papers to customs");
    }

    @Task(retry = 10)
    static void sendNewBox(TaskContext ctx, String shipmentId) {
        // Order a new box. Send the shipment ID along, so that a second try
        // doesn't order two.
        System.out.println(shipmentId + ": ordered a new box");
    }

    @Task(retry = 10)
    static void releaseVaccines(TaskContext ctx, String shipmentId) {
        // Tell the hospital that these vaccines are safe to use.
        System.out.println(shipmentId + ": safe to use");
    }

    // [start:track]
    public record Update(String id, String kind) {}

    @Workflow
    static String trackShipment(WorkflowContext ctx, String shipmentId) {
        var halfADay = Duration.ofHours(12);
        var seen = new HashSet<String>();
        int silent = 0;

        while (silent < 3) {
            var update = ctx.waitForEventWithTimeout("update", Update.class, halfADay);

            // Nothing for half a day: ask where the box is, and go on waiting.
            if (update.isEmpty()) {
                silent++;
                ctx.executeTask(Shipments::askCarrier, shipmentId).await();
                continue;
            }
            silent = 0;

            // The same update can come twice. Skip the second one.
            if (!seen.add(update.get().id())) continue;

            switch (update.get().kind()) {
                case "held_at_customs" ->
                        ctx.executeTask(Shipments::sendCustomsPapers, shipmentId).await();
                case "too_warm" -> {
                    ctx.executeTask(Shipments::sendNewBox, shipmentId).await();
                    return "spoiled";
                }
                case "delivered" -> {
                    ctx.executeTask(Shipments::releaseVaccines, shipmentId).await();
                    return "delivered";
                }
                default -> {} // Other updates only show that the box is on its way.
            }
        }

        ctx.executeTask(Shipments::sendNewBox, shipmentId).await();
        return "lost";
    }

    // [end:track]

    // [start:receive]
    /** Your web server calls this for every message from the carrier or the box. */
    static void receiveUpdate(Client client, String shipmentId, Update update) {
        var handle = client.getWorkflowHandle(String.class, shipmentId);
        handle.sendEvent("update", update);
    }
    // [end:receive]

    @Task(retry = 10)
    static void holdTransfer(TaskContext ctx, String transferId) {
        // Tell the payment system to keep this money back.
        System.out.println(transferId + ": held");
    }

    @Task(retry = 10)
    static void warnCustomer(TaskContext ctx, String account) {
        // Call the number that was on file before the password changed.
        System.out.println(account + ": warned the customer");
    }

    // [start:watch]
    public record Transfer(String id, int amount) {}

    /** Your website starts this when the password of an account changes. */
    @Workflow(name = "watch_account")
    static String watchAccount(WorkflowContext ctx, String account) {
        while (true) {
            var transfer =
                    ctx.waitForEventWithTimeout("transfer", Transfer.class, Duration.ofHours(1));

            // An hour without a transfer: nothing to worry about.
            if (transfer.isEmpty()) return "fine";

            if (transfer.get().amount() > 5000) {
                ctx.executeTask(Shipments::holdTransfer, transfer.get().id()).await();
                ctx.executeTask(Shipments::warnCustomer, account).await();
                return "held";
            }
        }
    }
    // [end:watch]
}
