// The samples for content/guides/core/state-management/index.mdx.
package shop;

import io.orcher.Client;
import io.orcher.Query;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

public class Imports {
    // [start:workflow]
    public record Progress(int done, int total) {}

    interface Queries {
        @Query(name = "progress")
        Progress getProgress(WorkflowContext ctx);
    }

    @Task
    static void importProduct(TaskContext ctx, String productId) {
        // Fetch the product and save it here.
        System.out.println("imported " + productId);
    }

    @Workflow
    static int importProducts(WorkflowContext ctx, List<String> productIds) {
        var done = new AtomicInteger();
        ctx.registerQueryHandler(Queries::getProgress, () -> new Progress(done.get(), productIds.size()));

        for (String productId : productIds) {
            ctx.executeTask(Imports::importProduct, productId).await();
            done.incrementAndGet();
        }
        return done.get();
    }

    // [end:workflow]

    // [start:ask]
    static void showProgress(Client client, String workflowId) {
        var handle = client.getWorkflowHandle(Integer.class, workflowId);
        Progress progress = handle.query(Queries::getProgress);
        System.out.println(progress.done() + " of " + progress.total());
    }
    // [end:ask]
}
