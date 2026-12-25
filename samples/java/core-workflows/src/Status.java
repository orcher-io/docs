// The sample for content/guides/core/workflows/lifecycle.mdx.
package shop;

import io.orcher.Client;
import io.orcher.WorkflowStatus;

public class Status {
    // [start:status]
    static void showOrder(Client client, String workflowId) {
        var run = client.getWorkflowHandle(String.class, workflowId).describe();

        System.out.println("status: " + run.status());
        if (run.status() == WorkflowStatus.RUNNING) {
            System.out.printf(
                    "waiting for: %d tasks, %d timers%n", run.pendingTasks(), run.pendingTimers());
        }
    }
    // [end:status]
}
