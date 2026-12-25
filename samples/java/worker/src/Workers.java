// The samples for content/guides/sdk/java/worker.mdx.
package shop;

import io.orcher.Interceptor;
import io.orcher.Plugin;
import io.orcher.PluginSetup;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Worker;

import java.time.Duration;

public class Workers {
    static final System.Logger log = System.getLogger("shop");

    // [start:several]
    static void runBoth() {
        var greetings =
                Worker.builder().taskQueue("greetings").definitions(Greetings.class).build();
        var images = Worker.builder().taskQueue("images").definitions(Images.class).build();

        // When one stops, stop the other.
        Thread.ofPlatform()
                .start(
                        () -> {
                            try {
                                greetings.run();
                            } finally {
                                images.shutdown();
                            }
                        });
        try {
            images.run();
        } finally {
            greetings.shutdown();
        }
    }

    // [end:several]

    // [start:tuning]
    static Worker tuned() {
        return Worker.builder()
                .taskQueue("images")
                .maxConcurrentTasks(20)
                .taskPollerCount(8)
                .maxLiveRuns(500)
                .shutdownGraceTime(Duration.ofMinutes(2))
                .versionId("2026-12-23")
                .build();
    }

    // [end:tuning]

    // [start:interceptor]
    static class Timing implements Interceptor {
        @Override
        public Object task(TaskContext ctx, Object input, Next<TaskContext> next) throws Exception {
            long start = System.nanoTime();
            try {
                return next.proceed(ctx, input);
            } finally {
                var took = Duration.ofNanos(System.nanoTime() - start);
                log.log(System.Logger.Level.INFO, ctx.taskType() + " took " + took);
            }
        }
    }

    static Worker timed() {
        return Worker.builder().taskQueue("images").interceptor(new Timing()).build();
    }

    // [end:interceptor]

    // [start:plugin]
    /** What workflows call. The plugin gives a worker the code. */
    public interface Ai {
        @Task(name = "ai.generate")
        String generate(TaskContext ctx, String prompt);
    }

    public record Models(String apiKey, Duration timeout) implements Plugin {
        @Override
        public String name() {
            return "ai";
        }

        @Override
        public void setup(PluginSetup setup) {
            setup.task(Ai::generate, this::generate).timeout(timeout);
        }

        private String generate(TaskContext ctx, String prompt) {
            // Call your model here, with apiKey.
            return "an answer to " + prompt;
        }
    }

    static Worker withModels() {
        var models = new Models(System.getenv("MODEL_API_KEY"), Duration.ofMinutes(1));
        return Worker.builder().taskQueue("chat").plugin(models).build();
    }
    // [end:plugin]
}
