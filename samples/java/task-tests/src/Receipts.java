// The samples for content/guides/core/tasks/testing.mdx.
package shop;

import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

// [start:define]
public class Receipts {
    public record Payment(String name, int cents) {}

    /** The logic: an ordinary method that needs nothing from Orcher. */
    static String receiptText(String name, int cents) {
        return "Thanks, %s. You paid $%d.%02d.".formatted(name, cents / 100, cents % 100);
    }

    @Task
    static String sendReceipt(TaskContext ctx, Payment payment) {
        String text = receiptText(payment.name(), payment.cents());
        // Send the text here, and return the message's ID.
        System.out.println(text);
        return "msg_1";
    }

    @Workflow
    static String finishOrder(WorkflowContext ctx, Payment payment) {
        String messageId = ctx.executeTask(Receipts::sendReceipt, payment).await();
        return "done, " + messageId;
    }
}
// [end:define]
