// A process that takes weeks: content/guides/patterns/long-running/index.mdx.
package shop;

import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;
import java.time.Duration;
import java.util.List;
import java.util.Optional;

public class Hiring {
    record Message(String to, String text) {}

    record LaptopOrder(String name, String model) {}

    @Task(retry = 20)
    static void tell(TaskContext ctx, Message message) {
        // Send an email, or a message in your office chat.
        System.out.println("to the " + message.to() + ": " + message.text());
    }

    @Task(retry = 20)
    static void orderLaptop(TaskContext ctx, LaptopOrder order) {
        // Use the name as the order reference, so that a second try doesn't order twice.
        System.out.println("ordered for " + order.name() + ": " + order.model());
    }

    @Task(retry = 20)
    static int daysUntilStart(TaskContext ctx, String name) {
        // Read the start date from your HR system. Return the days until then.
        return 21;
    }

    @Task(retry = 20)
    static void createAccounts(TaskContext ctx, String name) {
        // Create the email address, and give access to your tools.
        System.out.println("accounts created for " + name);
    }

    // [start:hire]
    @Workflow
    static String newHire(WorkflowContext ctx, String name) {
        // 1. Send the contract, and remind the new hire every 5 days.
        Optional<String> signed = Optional.empty();
        for (String text :
                List.of(
                        "Please sign your contract",
                        "We still need your signature",
                        "Last reminder")) {
            ctx.executeTask(Hiring::tell, new Message("new hire", text)).await();
            signed = ctx.waitForEventWithTimeout("signed", String.class, Duration.ofDays(5));
            if (signed.isPresent()) break;
        }
        if (signed.isEmpty()) return "not signed";

        // 2. Ask the manager which laptop to order. After 2 days, ask the department head.
        Optional<String> laptop = Optional.empty();
        for (String person : List.of("manager", "department head")) {
            String question = "Which laptop does " + name + " need?";
            ctx.executeTask(Hiring::tell, new Message(person, question)).await();
            laptop = ctx.waitForEventWithTimeout("laptop", String.class, Duration.ofDays(2));
            if (laptop.isPresent()) break;
        }
        ctx.executeTask(Hiring::orderLaptop, new LaptopOrder(name, laptop.orElse("standard")))
                .await();

        // 3. Sleep until the first day.
        int days = ctx.executeTask(Hiring::daysUntilStart, name).await();
        ctx.sleep(Duration.ofDays(days));
        ctx.executeTask(Hiring::createAccounts, name).await();

        // 4. A month later, remind the manager to talk to them.
        ctx.sleep(Duration.ofDays(30));
        String reminder = name + " started a month ago. How is it going?";
        ctx.executeTask(Hiring::tell, new Message("manager", reminder)).await();
        return "settled in";
    }
    // [end:hire]
}
