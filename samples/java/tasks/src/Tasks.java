// The samples for content/guides/sdk/java/tasks.mdx.
package shop;

import io.orcher.ApplicationException;
import io.orcher.RateLimitedException;
import io.orcher.Retry;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Worker;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse.BodyHandlers;
import java.sql.SQLException;
import java.time.Duration;
import java.util.List;

import javax.sql.DataSource;

public class Tasks {
    static final HttpClient http = HttpClient.newHttpClient();

    // [start:define]
    public record Charge(String orderId, int amountCents) {}

    @Task(retry = 5, timeout = "30s")
    static String chargeCard(TaskContext ctx, Charge charge) {
        // Call your payment provider here.
        return "ch_" + charge.orderId();
    }

    // [end:define]

    // [start:call]
    @Workflow
    static String checkout(WorkflowContext ctx, Charge charge) {
        return ctx.executeTask(Tasks::chargeCard, charge).timeout(Duration.ofMinutes(1)).await();
    }

    // [end:call]

    // [start:retry-policy]
    @Task(
            retryPolicy =
                    @Retry(
                            maxAttempts = 10,
                            initialInterval = "2s",
                            maxInterval = "2m",
                            nonRetryableErrorTypes = "CardDeclined"))
    static String captureCard(TaskContext ctx, Charge charge) {
        if (charge.amountCents() <= 0) {
            // Never retried.
            throw ApplicationException.nonRetryable(
                    "InvalidAmount", "the amount must be above zero");
        }
        if (charge.amountCents() > 100_000) {
            // Not retried either: the policy above lists its type.
            throw new ApplicationException("CardDeclined", "over the card's limit");
        }
        return "ch_" + charge.orderId();
    }

    // [end:retry-policy]

    // [start:rate-limited]
    @Task
    static String summarize(TaskContext ctx, String url) throws IOException, InterruptedException {
        var request = HttpRequest.newBuilder(URI.create(url)).build();
        var response = http.send(request, BodyHandlers.ofString());
        if (response.statusCode() == 429) {
            long seconds = response.headers().firstValueAsLong("Retry-After").orElse(30);
            throw new RateLimitedException(Duration.ofSeconds(seconds), "the provider is busy");
        }
        return response.body();
    }

    // [end:rate-limited]

    // [start:method]
    static class Accounts {
        private final DataSource database;

        Accounts(DataSource database) {
            this.database = database;
        }

        @Task
        void closeAccount(TaskContext ctx, String accountId) throws SQLException {
            try (var connection = database.getConnection();
                    var update =
                            connection.prepareStatement(
                                    "UPDATE accounts SET closed = true WHERE id = ?")) {
                update.setString(1, accountId);
                update.executeUpdate();
            }
        }
    }

    // [end:method]

    // [start:instance]
    static void runWorker(DataSource database) {
        var worker = Worker.builder().taskQueue("accounts").build();
        worker.registerTaskInstance(new Accounts(database));
        worker.run();
    }

    // [end:instance]

    // [start:method-call]
    @Workflow
    static void leave(WorkflowContext ctx, String accountId) {
        ctx.executeTask(Accounts::closeAccount, accountId).await();
    }

    // [end:method-call]

    // [start:heartbeat]
    record Progress(int done, int total) {}

    @Task(timeout = "1h")
    static int importRows(TaskContext ctx, List<String> rows) {
        int done = 0;
        for (String row : rows) {
            importRow(row);
            done++;
            ctx.heartbeat(new Progress(done, rows.size())); // throws once the task should stop
        }
        return done;
    }

    // [end:heartbeat]

    static void importRow(String row) {}

    // [start:cancel]
    @Task(timeout = "10m")
    static int export(TaskContext ctx, String url) throws IOException, InterruptedException {
        var request = HttpRequest.newBuilder(URI.create(url)).build();
        try {
            return http.send(request, BodyHandlers.discarding()).statusCode();
        } catch (InterruptedException e) {
            if (ctx.isCancelled()) {
                // The engine asked the task to stop. Clean up here.
            }
            throw e;
        }
    }

    // [end:cancel]

    // [start:idempotency]
    @Task
    static int pay(TaskContext ctx, Charge charge) throws IOException, InterruptedException {
        // The same on every attempt of this task, and no other's.
        String key = ctx.runId() + "/" + ctx.taskId();

        var request =
                HttpRequest.newBuilder(URI.create("https://payments.example.com/charges"))
                        .header("Idempotency-Key", key)
                        .POST(
                                HttpRequest.BodyPublishers.ofString(
                                        "{\"amount\":" + charge.amountCents() + "}"))
                        .build();
        return http.send(request, BodyHandlers.discarding()).statusCode();
    }

    // [end:idempotency]

    // [start:stream]
    @Task
    static String answer(TaskContext ctx, String prompt) {
        var answer = new StringBuilder();
        for (String token : generate(prompt)) {
            ctx.stream("tokens").write(token);
            answer.append(token);
        }
        ctx.recordUsage(120, 40).finishReason("stop").cost(0.0041, "USD");
        return answer.toString();
    }

    // [end:stream]

    /** Stands for a call to a model. */
    static List<String> generate(String prompt) {
        return List.of("You", " asked: ", prompt);
    }
}
