// The samples for content/guides/sdk/java/observability.mdx.
package shop;

import io.opentelemetry.sdk.OpenTelemetrySdk;
import io.opentelemetry.sdk.autoconfigure.AutoConfiguredOpenTelemetrySdk;
import io.orcher.LoggingInterceptor;
import io.orcher.Worker;
import io.orcher.opentelemetry.MetricsInterceptor;
import io.orcher.opentelemetry.RunIdGenerator;
import io.orcher.opentelemetry.TracingInterceptor;

import java.time.Duration;
import java.util.HashMap;
import java.util.Map;

public class Telemetry {
    private static final System.Logger log = System.getLogger("shop");

    // [start:logging]
    static Worker logged() {
        return Worker.builder()
                .taskQueue("orders")
                .interceptor(LoggingInterceptor.create())
                .build();
    }

    // [end:logging]

    // [start:sdk]
    /** Sends the program's traces and metrics to an OpenTelemetry collector. */
    static OpenTelemetrySdk startTelemetry() {
        return AutoConfiguredOpenTelemetrySdk.builder()
                .addTracerProviderCustomizer(
                        (provider, config) -> provider.setIdGenerator(RunIdGenerator.create()))
                .disableShutdownHook() // main closes it, after the worker has stopped
                .setResultAsGlobal()
                .build()
                .getOpenTelemetrySdk();
    }

    // [end:sdk]

    // [start:worker]
    public static void main(String[] args) {
        OpenTelemetrySdk telemetry = startTelemetry();
        Worker worker =
                Worker.builder()
                        .taskQueue("orders")
                        .interceptor(TracingInterceptor.create())
                        .interceptor(MetricsInterceptor.create())
                        .interceptor(LoggingInterceptor.create())
                        .build();

        // Ctrl+C or SIGTERM: let the worker stop, and then send what is left.
        Runtime.getRuntime()
                .addShutdownHook(
                        new Thread(
                                () -> {
                                    worker.shutdown();
                                    telemetry.close();
                                }));
        worker.run();
    }

    // [end:worker]

    // [start:engine-calls]
    /** Writes a line for each engine method whose calls failed in the last minute. */
    static void logEngineCalls(Worker worker) {
        Map<String, Long> before = new HashMap<>();
        while (true) {
            try {
                Thread.sleep(Duration.ofMinutes(1));
            } catch (InterruptedException e) {
                return;
            }
            var measured = worker.wireMetrics();
            if (measured.isEmpty()) {
                continue; // The worker hasn't started yet.
            }
            measured.get().methods().forEach((method, stats) -> {
                long failed = stats.transportErrors(); // The engine didn't answer.
                for (long refused : stats.statusErrors().values()) {
                    failed += refused;
                }
                long more = failed - before.getOrDefault(method, 0L);
                if (more > 0) {
                    log.log(System.Logger.Level.WARNING, "{0} calls to {1} failed", more, method);
                }
                before.put(method, failed);
            });
        }
    }

    // [end:engine-calls]

    static Worker sampled() {
        return Worker.builder()
                .taskQueue("orders")
                // [start:sampling]
                .interceptor(TracingInterceptor.create().sampleRatio(0.1))
                // [end:sampling]
                .build();
    }
}
