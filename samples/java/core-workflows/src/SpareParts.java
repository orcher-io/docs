// An agent that finds and orders a spare part: content/guides/use-cases/ai-agents.mdx.
package shop;

import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

public class SpareParts {
    /** The action is "look_up" or "order". */
    record Step(String action, String text, int cents) {}

    static Step askYourModel(List<String> notes) {
        // Stands in for your model. Send it the notes and the list of steps it may choose.
        if (notes.size() == 1 || notes.getFirst().startsWith("lost")) {
            return new Step("look_up", "Who has this pump in stock?", 0);
        }
        if (notes.getLast().startsWith("Refused")) {
            return new Step("order", "Sund, tomorrow", 90_000);
        }
        return new Step("order", "Nord, today", 240_000);
    }

    // [start:model]
    @Task(retry = 5)
    static Step chooseStep(TaskContext ctx, List<String> notes) {
        // The model reads all notes and answers with one step.
        Step step = askYourModel(notes);
        System.out.println("model: " + step.action() + " " + step.text());
        ctx.recordUsage(1200, 80).cost(0.0048, "USD");
        return step;
    }

    // [end:model]

    @Task(retry = 3)
    static String lookUp(TaskContext ctx, String question) {
        // Search your suppliers here.
        System.out.println("looked up: " + question);
        return "Nord has it today for 2,400 euros. Sund has it tomorrow for 900.";
    }

    record PartOrder(String orderId, String offer) {}

    @Task(retry = 10)
    static void askManager(TaskContext ctx, PartOrder order) {
        // Send a message with two buttons here. They send the event with this order ID.
        System.out.println(order.orderId() + ": please approve " + order.offer());
    }

    // [start:order]
    @Task(retry = 10)
    static String orderPart(TaskContext ctx, PartOrder order) {
        // Send the order ID along, so that the supplier takes a second try for the same order.
        System.out.println(order.orderId() + ": ordered from " + order.offer());
        return "ordered from " + order.offer();
    }

    // [end:order]

    // [start:agent]
    @Workflow(name = "find_part")
    static String findPart(WorkflowContext ctx, String problem) {
        var notes = new ArrayList<>(List.of(problem));

        for (int number = 1; number <= 30; number++) {
            // 1. The model reads the notes and chooses one step.
            Step step = ctx.executeTask(SpareParts::chooseStep, List.copyOf(notes)).await();

            // 2. A question: find the answer, and let the model read it.
            if (step.action().equals("look_up")) {
                notes.add(ctx.executeTask(SpareParts::lookUp, step.text()).await());
                continue;
            }

            // 3. An order: over 1,000 euros, a manager must say yes within two hours.
            var order = new PartOrder(ctx.workflowId() + "-" + number, step.text());
            if (step.cents() > 100_000) {
                ctx.executeTask(SpareParts::askManager, order).await();
                var approved =
                        ctx.waitForEventWithTimeout(
                                "approved-" + order.orderId(), Boolean.class, Duration.ofHours(2));
                if (!approved.orElse(false)) {
                    notes.add("Refused by the manager: " + order.offer());
                    continue;
                }
            }
            return ctx.executeTask(SpareParts::orderPart, order).await();
        }

        return "a person must take over";
    }
    // [end:agent]
}
