// A workflow that runs for two weeks: content/guides/patterns/long-running/index.mdx.
package shop;

import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;
import java.time.Duration;
import java.util.List;

public class Trials {
    // [start:trial]
    record Email(String to, String text) {}

    record Message(String text, int days) {}

    static final List<Message> MESSAGES =
            List.of(
                    new Message("Welcome! Your trial lasts 14 days.", 7),
                    new Message("You have a week left.", 6),
                    new Message("Your trial ends tomorrow.", 1));

    @Task(retry = 5)
    static void sendEmail(TaskContext ctx, Email email) {
        // Send the email here.
        System.out.println("to " + email.to() + ": " + email.text());
    }

    @Task(retry = 20)
    static void closeTrial(TaskContext ctx, String address) {
        // Move the account to the free plan here.
        System.out.println("trial of " + address + " closed");
    }

    @Workflow
    static String freeTrial(WorkflowContext ctx, String address) {
        for (Message message : MESSAGES) {
            ctx.executeTask(Trials::sendEmail, new Email(address, message.text())).await();

            // Wait until the customer picks a plan, or the days have passed.
            var plan =
                    ctx.waitForEventWithTimeout(
                            "upgraded", String.class, Duration.ofDays(message.days()));
            if (plan.isPresent()) {
                return plan.get();
            }
        }

        ctx.executeTask(Trials::closeTrial, address).await();
        return "free";
    }
    // [end:trial]
}
