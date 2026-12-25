// Many tasks at once: content/guides/patterns/fan-out-fan-in/index.mdx.
package shop;

import io.orcher.Task;
import io.orcher.TaskCall;
import io.orcher.TaskContext;
import io.orcher.TaskFailedException;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;
import java.util.ArrayList;
import java.util.List;

public class Invoices {
    // [start:invoices]
    @Task(retry = 3)
    static void sendInvoice(TaskContext ctx, String customer) {
        // Send the invoice here.
        if (!customer.contains("@")) {
            throw new IllegalArgumentException(customer + " is not an address");
        }
    }

    @Workflow
    static List<String> sendInvoices(WorkflowContext ctx, List<String> customers) {
        // Fan out: start every task.
        var calls = new ArrayList<TaskCall<Void>>();
        for (String customer : customers) {
            calls.add(ctx.executeTask(Invoices::sendInvoice, customer));
        }

        // Fan in: wait until all have ended.
        var failed = new ArrayList<String>();
        for (int i = 0; i < calls.size(); i++) {
            try {
                calls.get(i).await();
            } catch (TaskFailedException e) {
                failed.add(customers.get(i));
            }
        }
        return failed;
    }
    // [end:invoices]
}
