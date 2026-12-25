// The samples for content/guides/core/tasks/streams.mdx.
package shop;

import io.orcher.StreamChunk;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.WorkflowHandle;

import java.util.List;

public class Streams {
    // [start:write]
    @Task
    static String writeAnswer(TaskContext ctx, String prompt) {
        var answer = new StringBuilder();
        for (String token : generate(prompt)) {
            ctx.stream("tokens").write(token);
            answer.append(token);
        }

        // Take these numbers from the provider's reply.
        ctx.recordUsage(120, 40).finishReason("stop").cost(0.0041, "USD");
        return answer.toString();
    }

    // [end:write]

    /** Stands for a call to a model. */
    static List<String> generate(String prompt) {
        return List.of("You", " asked: ", prompt);
    }

    // [start:read]
    static void showAnswer(WorkflowHandle<String> handle) {
        int attempt = 1;
        for (StreamChunk chunk : handle.stream("tokens")) {
            if (chunk.attempt() != attempt) {
                attempt = chunk.attempt();
                System.out.println("\n(starting again)");
            }
            System.out.print(chunk.value(String.class));
        }
    }

    // [end:read]

    // [start:resume]
    static long readOn(WorkflowHandle<String> handle, long offset) {
        var tokens = handle.stream("tokens").fromOffset(offset);
        tokens.next().ifPresent(chunk -> System.out.print(chunk.value(String.class)));
        return tokens.nextOffset();
    }
    // [end:resume]
}
