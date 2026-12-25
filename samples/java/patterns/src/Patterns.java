// The samples for content/guides/sdk/java/patterns.mdx.
package shop;

import io.orcher.ChildWorkflowCall;
import io.orcher.Saga;
import io.orcher.Task;
import io.orcher.TaskCall;
import io.orcher.TaskContext;
import io.orcher.TaskFailedException;
import io.orcher.Worker;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

public class Patterns {
    // [start:saga]
    public record Trip(String hotel, String flight, String card) {}

    @Workflow
    static String bookTrip(WorkflowContext ctx, Trip trip) {
        var saga = new Saga();

        saga.addStep(() -> ctx.executeTask(Patterns::bookHotel, trip.hotel()).await())
                .withCompensation(
                        () -> ctx.executeTask(Patterns::cancelHotel, trip.hotel()).await())
                .execute();

        // A compensation that needs the step's result.
        String flightId =
                saga.addStep(() -> ctx.executeTask(Patterns::bookFlight, trip.flight()).await())
                        .execute(); // when it fails, the hotel is cancelled, and it throws
        saga.addCompensation(
                "cancel flight", () -> ctx.executeTask(Patterns::cancelFlight, flightId).await());

        // When this fails, the flight and then the hotel are cancelled.
        String chargeId =
                saga.addStep(() -> ctx.executeTask(Patterns::chargeTrip, trip.card()).await())
                        .execute();
        saga.commit();
        return chargeId;
    }

    // [end:saga]

    @Task
    static String bookHotel(TaskContext ctx, String hotel) {
        return "ht_" + hotel;
    }

    @Task(retry = 10)
    static void cancelHotel(TaskContext ctx, String hotel) {}

    @Task
    static String bookFlight(TaskContext ctx, String flight) {
        return "fl_" + flight;
    }

    @Task(retry = 10)
    static void cancelFlight(TaskContext ctx, String flightId) {}

    @Task
    static String chargeTrip(TaskContext ctx, String card) {
        return "ch_" + card;
    }

    // [start:parallel]
    @Task
    static String resizeImage(TaskContext ctx, String url) {
        return url + "?w=640";
    }

    @Workflow
    static List<String> resizeAll(WorkflowContext ctx, List<String> urls) {
        var calls = new ArrayList<TaskCall<String>>();
        for (String url : urls) {
            calls.add(ctx.executeTask(Patterns::resizeImage, url));
        }
        var resized = new ArrayList<String>();
        for (var call : calls) {
            resized.add(call.await());
        }
        return resized;
    }

    // [end:parallel]

    // [start:fan-out]
    @Workflow
    static int sumChunk(WorkflowContext ctx, List<Integer> rows) {
        return rows.stream().mapToInt(Integer::intValue).sum();
    }

    @Workflow
    static int sumAll(WorkflowContext ctx, List<Integer> rows) {
        // Fan out: start one child per chunk without waiting.
        var children = new ArrayList<ChildWorkflowCall<Integer>>();
        for (int from = 0; from < rows.size(); from += 1_000) {
            var chunk = rows.subList(from, Math.min(from + 1_000, rows.size()));
            String id = ctx.workflowId() + "-chunk-" + children.size();
            children.add(ctx.executeChildWorkflow(Patterns::sumChunk, chunk).workflowId(id));
        }
        // Fan in: wait for each result.
        int total = 0;
        for (var child : children) {
            total += child.await();
        }
        return total;
    }

    // [end:fan-out]

    // [start:approval]
    public record Decision(boolean approved, String reviewer) {}

    @Workflow
    static String publishDocument(WorkflowContext ctx, String documentId) {
        ctx.executeTask(Patterns::askForReview, documentId).await();
        var decision = ctx.waitForEventWithTimeout("decision", Decision.class, Duration.ofDays(7));
        if (decision.isEmpty()) {
            return "expired";
        }
        return decision.get().approved() ? "published" : "rejected by " + decision.get().reviewer();
    }

    // [end:approval]

    @Task
    static void askForReview(TaskContext ctx, String documentId) {}

    // [start:partial-failures]
    public record Report(List<String> resized, List<String> failed) {}

    @Workflow
    static Report resizeWhatWorks(WorkflowContext ctx, List<String> urls) {
        var calls = new ArrayList<TaskCall<String>>();
        for (String url : urls) {
            calls.add(ctx.executeTask(Patterns::resizeImage, url));
        }
        var report = new Report(new ArrayList<>(), new ArrayList<>());
        for (int i = 0; i < urls.size(); i++) {
            try {
                report.resized().add(calls.get(i).await());
            } catch (TaskFailedException e) {
                report.failed().add(urls.get(i));
            }
        }
        return report;
    }

    // [end:partial-failures]

    // [start:state-machine]
    enum State {
        TRIAL,
        ACTIVE,
        ENDED
    }

    @Workflow
    static void subscription(WorkflowContext ctx, String customerId) {
        var state = State.TRIAL;
        while (state != State.ENDED) {
            ctx.setState("state", state);
            state =
                    switch (state) {
                        case TRIAL -> {
                            var paid =
                                    ctx.waitForEventWithTimeout(
                                            "paid", Boolean.class, Duration.ofDays(14));
                            yield paid.orElse(false) ? State.ACTIVE : State.ENDED;
                        }
                        case ACTIVE -> {
                            ctx.waitForEvent("cancelled");
                            yield State.ENDED;
                        }
                        case ENDED -> State.ENDED;
                    };
        }
        ctx.setState("state", state);
    }

    // [end:state-machine]

    // [start:shared-client]
    record Catalog(HttpClient http) {
        @Task
        int fetchProduct(TaskContext ctx, String url) throws IOException, InterruptedException {
            var request = HttpRequest.newBuilder(URI.create(url)).build();
            return http.send(request, BodyHandlers.discarding()).statusCode();
        }
    }

    static void shareClient(Worker worker) {
        var http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
        worker.registerTaskInstance(new Catalog(http));
    }

    // [end:shared-client]

    // [start:by-reference]
    @Task
    static String extractRows(TaskContext ctx, String source) {
        // Write the rows to object storage, and return where they are.
        return "s3://exports/" + ctx.runId() + ".parquet";
    }

    @Task
    static int loadRows(TaskContext ctx, String location) {
        // Read the rows from location.
        return 1_000_000;
    }

    @Workflow
    static int copyTable(WorkflowContext ctx, String source) {
        String location = ctx.executeTask(Patterns::extractRows, source).await();
        return ctx.executeTask(Patterns::loadRows, location).await();
    }
    // [end:by-reference]
}
