// The samples for content/guides/core/tasks/rate-limits.mdx.
package shop;

import io.orcher.RateLimitedException;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

import java.time.Duration;

public class Limits {
    // [start:call]
    @Workflow
    static String answer(WorkflowContext ctx, String question) {
        // About 4 characters are one token, and the reply takes up to 500.
        long expected = question.length() / 4 + 500;
        return ctx.executeTask(Limits::askModel, question).rateLimit("openai", expected).await();
    }

    // [end:call]

    record Reply(int status, long retryAfter, String text, long totalTokens) {}

    static Reply callProvider(String prompt) {
        return new Reply(200, 0, "You asked: " + prompt, 120);
    }

    // [start:task]
    @Task
    static String askModel(TaskContext ctx, String prompt) {
        var reply = callProvider(prompt);
        if (reply.status() == 429) {
            var wait = Duration.ofSeconds(reply.retryAfter());
            throw new RateLimitedException(wait, "the provider is busy");
        }

        ctx.recordRateLimitUse(reply.totalTokens());
        return reply.text();
    }
    // [end:task]
}
