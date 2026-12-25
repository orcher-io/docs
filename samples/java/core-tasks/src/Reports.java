// The samples for content/guides/core/tasks/configuration.mdx.
package shop;

import io.orcher.Retry;
import io.orcher.Task;
import io.orcher.TaskCanceledException;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

import java.time.Duration;
import java.util.List;

public class Reports {
    // [start:define]
    @Task(
            retryPolicy =
                    @Retry(
                            maxAttempts = 5,
                            initialInterval = "2s",
                            maxInterval = "1m",
                            backoffCoefficient = 2),
            timeout = "10m")
    static String buildReport(TaskContext ctx, String month) {
        System.out.printf("attempt %d for %s%n", ctx.attempt(), month);
        // Build the report here.
        return "reports/" + month + ".pdf";
    }

    // [end:define]

    // [start:call]
    @Workflow
    static String previewReport(WorkflowContext ctx, String month) {
        return ctx.executeTask(Reports::buildReport, month)
                .timeout(Duration.ofSeconds(30))
                .queueTimeout(Duration.ofSeconds(10))
                .await();
    }

    // [end:call]

    // [start:long]
    @Task(timeout = "1h")
    static int importRows(TaskContext ctx, List<String> rows) {
        int done = 0;
        for (String row : rows) {
            // Write the row here.
            System.out.println("row " + row);
            done++;
            try {
                ctx.heartbeat(done);
            } catch (TaskCanceledException e) {
                // Clean up here, then stop.
                throw e;
            }
        }
        return done;
    }
    // [end:long]
}
