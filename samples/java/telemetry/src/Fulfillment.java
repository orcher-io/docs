// The use case of content/guides/sdk/java/observability.mdx.
package shop;

import io.opentelemetry.api.GlobalOpenTelemetry;
import io.opentelemetry.instrumentation.javahttpclient.JavaHttpClientTelemetry;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;

public class Fulfillment {
    // [start:tasks]
    public record Order(String id, int cents, String address) {}

    // It opens a span for each request, and sends the trace along.
    static final HttpClient web =
            JavaHttpClientTelemetry.create(GlobalOpenTelemetry.get())
                    .wrap(HttpClient.newHttpClient());

    static final String CARRIER_URL = System.getenv("CARRIER_URL");

    @Task(name = "book_carrier", retry = 10)
    static String bookCarrier(TaskContext ctx, Order order)
            throws IOException, InterruptedException {
        var request =
                HttpRequest.newBuilder(URI.create(CARRIER_URL + "/bookings"))
                        .header("Idempotency-Key", order.id())
                        .POST(BodyPublishers.ofString(order.address()))
                        .build();
        var response = web.send(request, BodyHandlers.discarding());
        if (response.statusCode() != 201) {
            throw new IOException("the carrier answered " + response.statusCode());
        }
        return response.headers().firstValue("Location").orElseThrow();
    }

    // [end:tasks]

    @Task(name = "charge_card")
    static String chargeCard(TaskContext ctx, Order order) {
        return "ch_" + order.id();
    }

    @Task(name = "send_confirmation")
    static String sendConfirmation(TaskContext ctx, String booking) {
        return "sent";
    }

    // [start:workflow]
    @Workflow(name = "fulfill_order")
    static String fulfillOrder(WorkflowContext ctx, Order order) {
        ctx.executeTask(Fulfillment::chargeCard, order).await();
        String booking = ctx.executeTask(Fulfillment::bookCarrier, order).await();
        return ctx.executeTask(Fulfillment::sendConfirmation, booking).await();
    }
    // [end:workflow]
}
