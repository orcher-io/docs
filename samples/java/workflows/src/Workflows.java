// The samples for content/guides/sdk/java/workflows.mdx.
package shop;

import io.orcher.OrphanPolicy;
import io.orcher.Query;
import io.orcher.RetryPolicy;
import io.orcher.Task;
import io.orcher.TaskCall;
import io.orcher.TaskContext;
import io.orcher.TaskFailedException;
import io.orcher.Update;
import io.orcher.Workflow;
import io.orcher.WorkflowCanceledException;
import io.orcher.WorkflowContext;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

public class Workflows {
    private static final System.Logger log = System.getLogger("shop");

    // [start:define]
    public record Order(String id, String email) {}

    public record Receipt(String orderId, String chargeId) {}

    @Workflow
    static Receipt processOrder(WorkflowContext ctx, Order order) {
        String chargeId = ctx.executeTask(Workflows::chargeCard, order).await();
        return new Receipt(order.id(), chargeId);
    }

    // [end:define]

    @Task
    static String chargeCard(TaskContext ctx, Order order) {
        return "ch_" + order.id();
    }

    @Task
    static void sendEmail(TaskContext ctx, String email) {}

    // [start:name]
    @Workflow(name = "cleanup")
    static void cleanUp(WorkflowContext ctx) {
        ctx.sleep(Duration.ofHours(1));
    }

    // [end:name]

    // [start:options]
    @Workflow
    static String chargeSoon(WorkflowContext ctx, Order order) {
        return ctx.executeTask(Workflows::chargeCard, order)
                .timeout(Duration.ofSeconds(30))
                .retryPolicy(RetryPolicy.maxAttempts(10).maxInterval(Duration.ofMinutes(5)))
                .priority(5)
                .await();
    }

    // [end:options]

    // [start:elsewhere]
    /** Runs on a worker written in Python. */
    interface Fraud {
        @Task(name = "score_fraud")
        double score(TaskContext ctx, Order order);
    }

    @Workflow
    static boolean checkOrder(WorkflowContext ctx, Order order) {
        return ctx.executeTask(Fraud::score, order).await() < 0.8;
    }

    // [end:elsewhere]

    @Task
    static int priceItem(TaskContext ctx, String item) {
        return 100 * item.length();
    }

    // [start:parallel]
    @Workflow
    static int priceOrder(WorkflowContext ctx, List<String> items) {
        // Each call starts here, and none waits for another.
        var prices = new ArrayList<TaskCall<Integer>>();
        for (String item : items) {
            prices.add(ctx.executeTask(Workflows::priceItem, item));
        }
        int total = 0;
        for (var price : prices) {
            total += price.await();
        }
        return total;
    }

    // [end:parallel]

    // [start:async]
    @Workflow
    static String chargeAndNotify(WorkflowContext ctx, Order order) {
        // Two steps that follow one another, beside the charge.
        var followUp =
                ctx.async(
                        () -> {
                            ctx.sleep(Duration.ofMinutes(10));
                            ctx.executeTask(Workflows::sendEmail, order.email()).await();
                        });
        String chargeId = ctx.executeTask(Workflows::chargeCard, order).await();
        followUp.await();
        return chargeId;
    }

    // [end:async]

    // [start:inline]
    @Workflow
    static String onboard(WorkflowContext ctx, String email) {
        return ctx.execute("choose region", String.class, () -> lookUpRegion(email));
    }

    // [end:inline]

    static String lookUpRegion(String email) {
        return "eu";
    }

    // [start:timers]
    @Workflow
    static void trial(WorkflowContext ctx, String email) {
        ctx.sleep(Duration.ofDays(14));
        ctx.executeTask(Workflows::sendEmail, email).await();
    }

    // [end:timers]

    // [start:child]
    @Workflow
    static String shipOrder(WorkflowContext ctx, Order order) {
        // Start the child and wait for its result.
        Receipt receipt =
                ctx.executeChildWorkflow(Workflows::processOrder, order)
                        .workflowId(ctx.workflowId() + "-payment")
                        .executionTimeout(Duration.ofHours(1))
                        .await();

        // Or start it and keep a handle, to work with it while it runs.
        var trial =
                ctx.startChildWorkflow(Workflows::trial, order.email())
                        .orphanPolicy(OrphanPolicy.ABANDON)
                        .handle();
        return receipt.chargeId() + " " + trial.workflowId();
    }

    // [end:child]

    // [start:events]
    public record Decision(boolean approved, String reviewer) {}

    @Workflow
    static String review(WorkflowContext ctx, String documentId) {
        // As long as it takes.
        String submittedBy = ctx.waitForEvent("submitted", String.class);
        // At most three days.
        var decision = ctx.waitForEventWithTimeout("decision", Decision.class, Duration.ofDays(3));
        if (decision.isEmpty()) {
            return "from " + submittedBy + ", expired";
        }
        return (decision.get().approved() ? "approved by " : "rejected by ")
                + decision.get().reviewer();
    }

    // [end:events]

    // [start:failures]
    @Workflow
    static String chargeOrInvoice(WorkflowContext ctx, Order order) {
        try {
            return ctx.executeTask(Workflows::chargeCard, order).await();
        } catch (TaskFailedException e) {
            if (!e.errorType().equals("CardDeclined")) {
                throw e;
            }
            ctx.executeTask(Workflows::sendEmail, order.email()).await();
            return "invoiced";
        }
    }

    // [end:failures]

    // [start:cancel]
    @Workflow
    static String reserve(WorkflowContext ctx, Order order) {
        String chargeId = ctx.executeTask(Workflows::chargeCard, order).await();
        try {
            ctx.sleep(Duration.ofDays(1));
        } catch (WorkflowCanceledException e) {
            // Every later call works as usual, so there is time to clean up.
            ctx.executeTask(Workflows::refundCard, chargeId).await();
            throw e; // the workflow ends as cancelled
        }
        return chargeId;
    }

    // [end:cancel]

    @Task(retry = 10)
    static void refundCard(TaskContext ctx, String chargeId) {}

    // [start:queries]
    @Query
    static String getStatus(WorkflowContext ctx) {
        return ctx.getState("status", String.class).orElse("new");
    }

    @Update
    static boolean changeAddress(WorkflowContext ctx, String address) {
        if (address.isBlank()) {
            throw new IllegalArgumentException("an address is needed");
        }
        ctx.setState("address", address);
        return true;
    }

    @Workflow
    static String deliver(WorkflowContext ctx, Order order) {
        ctx.setState("status", "packing");
        ctx.waitForEvent("packed");
        ctx.setState("status", "shipped");
        return ctx.getState("address", String.class).orElse("no address given");
    }

    // [end:queries]

    // [start:handlers]
    interface Sending {
        @Query
        int getRemaining(WorkflowContext ctx);
    }

    @Workflow
    static int sendAll(WorkflowContext ctx, List<String> emails) {
        var remaining = new ArrayList<>(emails);
        ctx.registerQueryHandler(Sending::getRemaining, () -> remaining.size());
        while (!remaining.isEmpty()) {
            ctx.executeTask(Workflows::sendEmail, remaining.getFirst()).await();
            remaining.removeFirst();
        }
        return emails.size();
    }

    // [end:handlers]

    // [start:deterministic]
    public record Draw(String id, String winner, Instant drawnAt) {}

    @Workflow
    static Draw lottery(WorkflowContext ctx, List<String> entrants) {
        String winner = ctx.random().choose(entrants);
        return new Draw(ctx.random().uuid(), winner, ctx.time().now());
    }

    // [end:deterministic]

    // [start:elapsed]
    public record Claim(String id, String email) {}

    /** The customer has 14 days to send all three documents. */
    @Workflow
    static String collectDocuments(WorkflowContext ctx, Claim claim) {
        var deadline = Duration.ofDays(14);
        for (int received = 0; received < 3; received++) {
            Duration left = deadline.minus(ctx.time().elapsed());
            if (!left.isPositive()
                    || ctx.waitForEventWithTimeout("document", String.class, left).isEmpty()) {
                return "closed";
            }
        }
        return "complete";
    }

    // [end:elapsed]

    // [start:logging]
    @Workflow
    static void logged(WorkflowContext ctx, String email) {
        if (!ctx.isReplaying()) {
            log.log(System.Logger.Level.INFO, "sending from " + ctx.workflowId());
        }
        ctx.executeTask(Workflows::sendEmail, email).await();
    }

    // [end:logging]

    // [start:patched]
    @Workflow
    static String fulfil(WorkflowContext ctx, Order order) {
        if (ctx.patched("fraud-check")) {
            ctx.executeTask(Fraud::score, order).await();
        }
        return ctx.executeTask(Workflows::chargeCard, order).await();
    }

    // [end:patched]

    @Task
    static int readPage(TaskContext ctx, int position) {
        return position + 1;
    }

    // [start:restart]
    @Workflow
    static void poll(WorkflowContext ctx, int position) {
        int next = position;
        for (int i = 0; i < 100; i++) {
            next = ctx.executeTask(Workflows::readPage, next).await();
            ctx.sleep(Duration.ofMinutes(1));
        }
        throw ctx.restartFresh(next);
    }
    // [end:restart]
}
