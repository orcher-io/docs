// The samples for content/guides/core/error-handling/index.mdx.
package shop;

import io.orcher.ApplicationException;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.TaskFailedException;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

public class Payments {
    // [start:handle]
    @Task(retry = 5)
    static String chargeCustomer(TaskContext ctx, String card) {
        // Call your payment provider here. A network error is tried again.
        if (card.equals("expired")) {
            throw ApplicationException.nonRetryable("CardDeclined", "the card has expired");
        }
        return "paid with " + card;
    }

    @Workflow
    static String payOrder(WorkflowContext ctx, String card) {
        try {
            return ctx.executeTask(Payments::chargeCustomer, card).await();
        } catch (TaskFailedException e) {
            if (e.errorType().equals("CardDeclined")) {
                return "ask for another card";
            }
            throw e;
        }
    }
    // [end:handle]
}
