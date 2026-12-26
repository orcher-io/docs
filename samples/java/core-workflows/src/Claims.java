// One insurance claim, three kinds of machines: content/guides/operations/queue/index.mdx.
package shop;

import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Worker;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

public class Claims {
    record ClaimPayment(String claimId, int cents) {}

    @Task(retry = 5)
    static int readPhotos(TaskContext ctx, String claimId) {
        // Run your model on the photos here.
        System.out.println(claimId + ": photos read");
        return 120_000;
    }

    @Task(retry = 10)
    static void sendPayment(TaskContext ctx, ClaimPayment payment) {
        // Call the bank here, with the claim ID as the idempotency key.
        System.out.println(payment.claimId() + ": paid " + payment.cents());
    }

    @Task(retry = 10)
    static void writeLetter(TaskContext ctx, String claimId) {
        System.out.println(claimId + ": letter sent");
    }

    // [start:claim]
    @Workflow(name = "settle_claim")
    static void settleClaim(WorkflowContext ctx, String claimId) {
        // 1. Machines with a graphics card look at the photos.
        int cents =
                ctx.executeChildWorkflow(Claims::estimateDamage, claimId).taskQueue("gpu").await();

        // 2. Only the machines in the payments network can reach the bank.
        var payment = new ClaimPayment(claimId, cents);
        ctx.executeChildWorkflow(Claims::payClaim, payment).taskQueue("payments").await();

        // 3. A task runs on the queue of its own workflow, here "claims".
        ctx.executeTask(Claims::writeLetter, claimId).await();
    }

    @Workflow(name = "estimate_damage")
    static int estimateDamage(WorkflowContext ctx, String claimId) {
        return ctx.executeTask(Claims::readPhotos, claimId).await();
    }

    @Workflow(name = "pay_claim")
    static void payClaim(WorkflowContext ctx, ClaimPayment payment) {
        ctx.executeTask(Claims::sendPayment, payment).await();
    }

    // [end:claim]

    // [start:worker]
    static void runWorker() throws Exception {
        // The same program runs everywhere. Its settings say which work it takes.
        var settings = System.getenv();
        Worker.builder()
                .serverUrl("http://localhost:50051")
                .taskQueue(settings.getOrDefault("TASK_QUEUE", "claims"))
                .maxConcurrentTasks(Integer.parseInt(settings.getOrDefault("MAX_TASKS", "100")))
                .build()
                .run();
    }
    // [end:worker]
}
