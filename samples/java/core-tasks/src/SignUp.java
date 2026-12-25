// The samples for content/guides/core/tasks/getting-started.mdx.
package shop;

import io.orcher.ApplicationException;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

public class SignUp {
    // [start:define]
    public record User(String id, String email) {}

    @Task(retry = 5, timeout = "30s")
    static String sendWelcome(TaskContext ctx, User user) {
        if (!user.email().contains("@")) {
            // Trying again can't fix this, so the task fails at once.
            throw ApplicationException.nonRetryable("InvalidEmail", "not an email address");
        }

        // The same on every attempt, so the provider can ignore a repeat.
        String key = ctx.workflowId() + ":" + ctx.taskId();

        // Call your email provider here, and pass it the key.
        System.out.printf("welcome sent to %s (%s)%n", user.email(), key);
        return "msg_" + user.id();
    }

    // [end:define]

    // [start:call]
    @Workflow
    static String signUp(WorkflowContext ctx, User user) {
        return ctx.executeTask(SignUp::sendWelcome, user).await();
    }
    // [end:call]
}
