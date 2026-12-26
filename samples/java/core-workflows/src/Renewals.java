// A payment that takes a month: content/guides/use-cases/financial-workflows/index.mdx.
package shop;

import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;
import java.time.Duration;

public class Renewals {
    record Notice(String planId, String text) {}

    @Task(retry = 10)
    static int checkRisk(TaskContext ctx, String planId) {
        // Ask your risk service. Return a score from 0 to 100.
        return planId.startsWith("risky") ? 90 : 10;
    }

    @Task(retry = 10)
    static void askRiskTeam(TaskContext ctx, String planId) {
        // Open a case for the risk team, with a link to the plan.
        System.out.println(planId + ": please review");
    }

    @Task(retry = 10)
    static void emailCustomer(TaskContext ctx, Notice notice) {
        // Send an email to the customer who owns the plan.
        System.out.println(notice.planId() + ": " + notice.text());
    }

    // [start:charge]
    @Task(retry = 10)
    static boolean chargePlan(TaskContext ctx, String paymentId) {
        // Send the payment ID to the payment service as the idempotency key.
        // Return true if the card was charged, and false if it was declined.
        // If the service doesn't answer, throw an exception. The task then runs again.
        boolean declined = paymentId.startsWith("no-money");
        System.out.println(paymentId + (declined ? ": declined" : ": charged"));
        return !declined;
    }

    // [end:charge]

    @Task(retry = 10)
    static void suspendPlan(TaskContext ctx, String planId) {
        System.out.println(planId + ": suspended");
    }

    @Task(retry = 10)
    static void refundPlan(TaskContext ctx, String paymentId) {
        // Refund by payment ID, so that a second try doesn't refund twice.
        System.out.println(paymentId + ": refunded");
    }

    // [start:renewal]
    @Workflow
    static String renewPlan(WorkflowContext ctx, String planId) {
        // 1. A person looks at risky payments. No answer means no.
        if (ctx.executeTask(Renewals::checkRisk, planId).await() > 80) {
            ctx.executeTask(Renewals::askRiskTeam, planId).await();
            var approved =
                    ctx.waitForEventWithTimeout("reviewed", Boolean.class, Duration.ofDays(2));
            if (!approved.orElse(false)) return "refused";
        }

        // 2. Charge the card. If it is declined, wait for a new card and try again.
        String paid = null;
        for (int attempt = 1; attempt <= 3 && paid == null; attempt++) {
            if (attempt > 1) {
                String text = "Your card was declined. Please check it.";
                ctx.executeTask(Renewals::emailCustomer, new Notice(planId, text)).await();
                ctx.waitForEventWithTimeout("card_updated", String.class, Duration.ofDays(3));
            }
            String paymentId = planId + "-" + attempt;
            if (ctx.executeTask(Renewals::chargePlan, paymentId).await()) paid = paymentId;
        }
        if (paid == null) {
            ctx.executeTask(Renewals::suspendPlan, planId).await();
            return "suspended";
        }
        var thanks = new Notice(planId, "Thank you for your payment");
        ctx.executeTask(Renewals::emailCustomer, thanks).await();

        // 3. The customer can ask for a refund for 30 days.
        var refund = ctx.waitForEventWithTimeout("refund", String.class, Duration.ofDays(30));
        if (refund.isEmpty()) return "paid";
        ctx.executeTask(Renewals::refundPlan, paid).await();
        var sent = new Notice(planId, "Your money is on its way");
        ctx.executeTask(Renewals::emailCustomer, sent).await();
        return "refunded";
    }
    // [end:renewal]
}
