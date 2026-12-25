// The samples for content/guides/sdk/java/sessions.mdx.
package shop;

import io.orcher.SessionOptions;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.TaskFailedException;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

import java.time.Duration;

public class Sessions {
    // [start:session]
    @Task(timeout = "10m")
    static String download(TaskContext ctx, String url) {
        // Save the file to this worker's disk.
        return "/tmp/" + ctx.runId() + ".mp4";
    }

    @Task(timeout = "1h")
    static String transcode(TaskContext ctx, String path) {
        // Read the file from this worker's disk.
        return path + ".webm";
    }

    @Workflow
    static String processVideo(WorkflowContext ctx, String url) {
        var options =
                SessionOptions.defaults()
                        .creationTimeout(Duration.ofMinutes(5))
                        .executionTimeout(Duration.ofHours(2));
        try (var session = ctx.createSession(options)) {
            String path = session.executeTask(Sessions::download, url).await();
            return session.executeTask(Sessions::transcode, path).await();
        }
    }

    // [end:session]

    // [start:recover]
    @Workflow
    static String processVideoSafely(WorkflowContext ctx, String url) {
        for (int attempt = 1; ; attempt++) {
            try {
                return onOneWorker(ctx, url);
            } catch (TaskFailedException e) {
                // The worker may be gone: start over on a new session.
                if (attempt == 3) {
                    throw e;
                }
            }
        }
    }

    static String onOneWorker(WorkflowContext ctx, String url) {
        var options = SessionOptions.defaults().executionTimeout(Duration.ofHours(2));
        var patience = Duration.ofMinutes(1);
        try (var session = ctx.createSession(options)) {
            // queueTimeout gives up on a task that no worker starts.
            String path =
                    session.executeTask(Sessions::download, url).queueTimeout(patience).await();
            return session.executeTask(Sessions::transcode, path).queueTimeout(patience).await();
        }
    }
    // [end:recover]
}
