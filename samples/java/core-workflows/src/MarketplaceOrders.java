// Undoing finished steps: content/guides/patterns/saga/index.mdx.
package shop;

import io.orcher.Saga;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;
import java.util.List;

public class MarketplaceOrders {
    record MarketOrder(String id, List<String> sellers) {}

    /** What one seller sends for an order. */
    record Parcel(String orderId, String seller) {}

    @Task(retry = 5)
    static void holdPayment(TaskContext ctx, String orderId) {
        // Ask the bank to set the money aside, with the order ID as the reference.
        System.out.println(orderId + ": payment held");
    }

    @Task(retry = 5)
    static void capturePayment(TaskContext ctx, String orderId) {
        // Take the money that is on hold.
        System.out.println(orderId + ": payment taken");
    }

    @Task(retry = 20)
    static void cancelPayment(TaskContext ctx, String orderId) {
        // Look up the payment by order ID. Release the hold, or refund the money
        // if it was taken. If there is no payment, that's fine.
        System.out.println(orderId + ": payment cancelled");
    }

    // [start:stock]
    @Task(retry = 5)
    static void reserveStock(TaskContext ctx, Parcel parcel) {
        // Ask the seller to reserve the items, and send the order ID along.
        if (parcel.seller().equals("sold-out")) {
            throw new IllegalStateException("sold out");
        }
        System.out.println(parcel.orderId() + ": stock reserved at " + parcel.seller());
    }

    @Task(retry = 20)
    static void releaseStock(TaskContext ctx, Parcel parcel) {
        // Release by order ID. If nothing is reserved, that's fine.
        System.out.println(parcel.orderId() + ": stock released at " + parcel.seller());
    }
    // [end:stock]

    @Task(retry = 5)
    static void bookCourier(TaskContext ctx, Parcel parcel) {
        System.out.println(parcel.orderId() + ": courier booked for " + parcel.seller());
    }

    @Task(retry = 20)
    static void cancelCourier(TaskContext ctx, Parcel parcel) {
        System.out.println(parcel.orderId() + ": courier cancelled for " + parcel.seller());
    }

    // [start:saga]
    @Workflow
    static String marketplaceOrder(WorkflowContext ctx, MarketOrder order) {
        var saga = new Saga();
        String id = order.id();

        // 1. Set the money aside. First say how to undo the step, then do it.
        saga.addCompensation(
                "cancel payment",
                () -> ctx.executeTask(MarketplaceOrders::cancelPayment, id).await());
        saga.addStep(() -> ctx.executeTask(MarketplaceOrders::holdPayment, id).await()).execute();

        // 2. Every seller reserves the items, and gets a courier.
        for (String seller : order.sellers()) {
            var parcel = new Parcel(id, seller);
            saga.addCompensation(
                    "release stock at " + seller,
                    () -> ctx.executeTask(MarketplaceOrders::releaseStock, parcel).await());
            saga.addStep(() -> ctx.executeTask(MarketplaceOrders::reserveStock, parcel).await())
                    .execute();

            saga.addCompensation(
                    "cancel courier for " + seller,
                    () -> ctx.executeTask(MarketplaceOrders::cancelCourier, parcel).await());
            saga.addStep(() -> ctx.executeTask(MarketplaceOrders::bookCourier, parcel).await())
                    .execute();
        }

        // 3. Everything is in place. Take the money.
        saga.addStep(() -> ctx.executeTask(MarketplaceOrders::capturePayment, id).await()).execute();

        // If any step fails for good, the ones before it are undone by now.
        saga.commit();
        return "ordered";
    }
    // [end:saga]
}
