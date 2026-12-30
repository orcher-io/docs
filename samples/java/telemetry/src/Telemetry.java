// The samples for content/guides/sdk/java/observability.mdx.
package shop;

import io.opentelemetry.sdk.OpenTelemetrySdk;
import io.opentelemetry.sdk.autoconfigure.AutoConfiguredOpenTelemetrySdk;
import io.orcher.LoggingInterceptor;
import io.orcher.Worker;
import io.orcher.opentelemetry.MetricsInterceptor;
import io.orcher.opentelemetry.RunIdGenerator;
import io.orcher.opentelemetry.TracingInterceptor;

public class Telemetry {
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

    static Worker sampled() {
        return Worker.builder()
                .taskQueue("orders")
                // [start:sampling]
                .interceptor(TracingInterceptor.create().sampleRatio(0.1))
                // [end:sampling]
                .build();
    }
}
