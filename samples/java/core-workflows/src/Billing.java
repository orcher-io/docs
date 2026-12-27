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

public class Billing {
    record Account(String customer, String month) {}

    @Task(retry = 10)
    static List<String> listCustomers(TaskContext ctx, String month) {
        // Read the IDs of the customers to bill from your database.
        return List.of("maria", "daniel", "sofia", "kim", "no-money");
    }

    @Task(retry = 10)
    static String createInvoice(TaskContext ctx, Account account) {
        // Add up what the customer used, and save the invoice under this ID.
        // A second try finds the invoice and leaves it as it is.
        return account.month() + "-" + account.customer();
    }

    @Task(retry = 5)
    static void payInvoice(TaskContext ctx, String invoiceId) {
        // Charge the card. Send the invoice ID along, so that nobody pays twice.
        if (invoiceId.endsWith("no-money")) {
            throw new IllegalStateException("card declined");
        }
        System.out.println(invoiceId + " paid");
    }

    @Task(retry = 10)
    static void tellFinance(TaskContext ctx, String text) {
        // Send an email to the finance team.
        System.out.println(text);
    }

    // [start:billing]
    @Workflow
    static List<String> monthEndBilling(WorkflowContext ctx, String month) {
        List<String> customers = ctx.executeTask(Billing::listCustomers, month).await();

        // 1. Fan out: make every invoice at once. Fan in: wait for all of them.
        var creating = new ArrayList<TaskCall<String>>();
        for (String customer : customers) {
            creating.add(ctx.executeTask(Billing::createInvoice, new Account(customer, month)));
        }
        var invoices = new ArrayList<String>();
        for (var call : creating) {
            invoices.add(call.await());
        }

        // 2. Nobody is charged until the finance team has looked at the invoices.
        String ready = month + ": " + invoices.size() + " invoices are ready";
        ctx.executeTask(Billing::tellFinance, ready).await();
        ctx.waitForEvent("approved");

        // 3. Fan out again: charge every customer at once.
        var paying = new ArrayList<TaskCall<Void>>();
        for (String invoice : invoices) {
            paying.add(ctx.executeTask(Billing::payInvoice, invoice));
        }
        var unpaid = new ArrayList<String>();
        for (int i = 0; i < paying.size(); i++) {
            try {
                paying.get(i).await();
            } catch (TaskFailedException e) {
                // A customer who can't pay doesn't stop the others.
                unpaid.add(invoices.get(i));
            }
        }

        ctx.executeTask(Billing::tellFinance, month + ": unpaid " + unpaid).await();
        return unpaid;
    }
    // [end:billing]
}
