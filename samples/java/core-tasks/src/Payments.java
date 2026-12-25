// The samples for content/guides/core/tasks/idempotency.mdx.
package shop;

import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

import java.util.Optional;

public class Payments {
    /** Stands in for a payment provider's client. */
    static class PaymentProvider {
        String charge(int cents, String key) {
            System.out.printf("charge %d with key %s%n", cents, key);
            return "ch_" + key;
        }

        Optional<String> findPayout(String reference) {
            System.out.println("look up " + reference);
            return Optional.empty();
        }

        String payOut(int cents, String reference) {
            System.out.printf("pay out %d for %s%n", cents, reference);
            return "po_" + reference;
        }
    }

    static final PaymentProvider provider = new PaymentProvider();

    // [start:key]
    public record Order(String id, int cents) {}

    @Task(retry = 5)
    static String chargeOrder(TaskContext ctx, Order order) {
        // The same on every attempt, because it comes from the order.
        String key = "order-" + order.id();
        return provider.charge(order.cents(), key);
    }

    // [end:key]

    // [start:workflow-key]
    public record Donation(String key, int cents) {}

    @Task(retry = 5)
    static String chargeOnce(TaskContext ctx, Donation donation) {
        return provider.charge(donation.cents(), donation.key());
    }

    @Workflow
    static String donate(WorkflowContext ctx, int cents) {
        // The same each time this workflow is replayed.
        String key = ctx.random().uuid();
        return ctx.executeTask(Payments::chargeOnce, new Donation(key, cents)).await();
    }

    // [end:workflow-key]

    // [start:look-up]
    public record Invoice(String id, int cents) {}

    @Task(retry = 5)
    static String paySeller(TaskContext ctx, Invoice invoice) {
        // An earlier attempt may have paid and then lost its worker.
        return provider.findPayout(invoice.id())
                .orElseGet(() -> provider.payOut(invoice.cents(), invoice.id()));
    }
    // [end:look-up]
}
