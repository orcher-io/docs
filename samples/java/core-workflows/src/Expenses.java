// The samples for content/guides/core/events/receiving-events.mdx.
package shop;

import io.orcher.Client;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

import java.util.List;

public class Expenses {
    // [start:wait]
    public record Decision(boolean approved, String by) {}

    @Workflow
    static String approveExpense(WorkflowContext ctx, String expenseId) {
        Decision decision = ctx.waitForEvent("decision", Decision.class);

        if (!decision.approved()) {
            return expenseId + " rejected by " + decision.by();
        }
        return expenseId + " approved by " + decision.by();
    }

    // [end:wait]

    // [start:send]
    static void sendDecision(Client client, String workflowId) {
        var handle = client.getWorkflowHandle(String.class, workflowId);
        handle.sendEvent("decision", new Decision(true, "maria"));
    }

    // [end:send]

    // [start:chain]
    @Workflow
    static String approveLargeExpense(WorkflowContext ctx, String expenseId) {
        for (String name : List.of("manager_decision", "finance_decision")) {
            Decision decision = ctx.waitForEvent(name, Decision.class);
            if (!decision.approved()) {
                return expenseId + " rejected by " + decision.by();
            }
        }
        return expenseId + " approved";
    }
    // [end:chain]
}
