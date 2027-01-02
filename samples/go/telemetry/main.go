// The samples for content/guides/sdk/go/observability.mdx.
package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	orcher "github.com/orcher-io/sdk-go"
	"github.com/orcher-io/sdk-go/orcherotel"
	"go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/exporters/otlp/otlpmetric/otlpmetrichttp"
	"go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracehttp"
	"go.opentelemetry.io/otel/propagation"
	sdkmetric "go.opentelemetry.io/otel/sdk/metric"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
)

// [start:logging]
func loggedWorker(ctx context.Context) (*orcher.Worker, error) {
	return orcher.NewWorkerBuilder().
		TaskQueue("orders").
		Logger(slog.New(slog.NewJSONHandler(os.Stderr, nil))).
		Interceptor(orcher.NewLoggingInterceptor(orcher.LoggingOptions{})).
		Build(ctx)
}

// [end:logging]

// [start:providers]
// startTelemetry sends the program's traces and metrics to an OpenTelemetry
// collector. The returned function sends what is left.
func startTelemetry(ctx context.Context) (func(context.Context) error, error) {
	spans, err := otlptracehttp.New(ctx)
	if err != nil {
		return nil, err
	}
	measurements, err := otlpmetrichttp.New(ctx)
	if err != nil {
		return nil, err
	}

	traces := sdktrace.NewTracerProvider(
		sdktrace.WithBatcher(spans),
		sdktrace.WithIDGenerator(orcherotel.NewIDGenerator()),
	)
	metrics := sdkmetric.NewMeterProvider(
		sdkmetric.WithReader(sdkmetric.NewPeriodicReader(measurements)),
	)
	otel.SetTracerProvider(traces)
	otel.SetMeterProvider(metrics)
	otel.SetTextMapPropagator(propagation.TraceContext{})

	return func(ctx context.Context) error {
		return errors.Join(traces.Shutdown(ctx), metrics.Shutdown(ctx))
	}, nil
}

// [end:providers]

// [start:worker]
func run(ctx context.Context) error {
	stopTelemetry, err := startTelemetry(ctx)
	if err != nil {
		return err
	}
	defer func() {
		// The worker has stopped by now, and so has ctx.
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := stopTelemetry(ctx); err != nil {
			slog.Error("some traces or metrics were not sent", "error", err)
		}
	}()

	worker, err := orcher.NewWorkerBuilder().
		TaskQueue("orders").
		Interceptor(orcherotel.NewTracingInterceptor(orcherotel.TracingOptions{})).
		Interceptor(orcherotel.NewMetricsInterceptor(orcherotel.MetricsOptions{})).
		Interceptor(orcher.NewLoggingInterceptor(orcher.LoggingOptions{})).
		Build(ctx)
	if err != nil {
		return err
	}
	return worker.Run(ctx)
}

// [end:worker]

// [start:sampling]
var someRuns = orcherotel.NewTracingInterceptor(orcherotel.TracingOptions{
	SampleRatio: 0.1,
})

// [end:sampling]

// [start:engine-metrics]
func runAndReportCalls(ctx context.Context, worker *orcher.Worker) error {
	_, err := orcherotel.ReportWireMetrics(worker, orcherotel.MetricsOptions{})
	if err != nil {
		return err
	}
	return worker.Run(ctx)
}

// [end:engine-metrics]

// [start:engine-calls]
// logEngineCalls writes a line for each engine method whose calls failed in the
// last minute.
func logEngineCalls(ctx context.Context, worker *orcher.Worker) {
	every := time.NewTicker(time.Minute)
	defer every.Stop()
	before := map[string]uint64{}
	for {
		select {
		case <-ctx.Done():
			return
		case <-every.C:
		}
		measured := worker.WireMetrics()
		if measured == nil {
			continue // The worker hasn't started yet.
		}
		for method, stats := range measured.Methods {
			failed := stats.TransportErrors // The engine didn't answer.
			for _, refused := range stats.StatusErrors {
				failed += refused
			}
			if failed > before[method] {
				slog.Warn("calls to the engine failed", "method", method, "failed", failed-before[method])
			}
			before[method] = failed
		}
	}
}

// [end:engine-calls]

// [start:tasks]
type Order struct {
	ID      string `json:"id"`
	Cents   int    `json:"cents"`
	Address string `json:"address"`
}

// Its transport opens a span for each request, and sends the trace along.
var web = &http.Client{Transport: otelhttp.NewTransport(http.DefaultTransport)}

var carrierURL = os.Getenv("CARRIER_URL")

var BookCarrier = orcher.Task("book_carrier",
	func(ctx orcher.TaskContext, order Order) (string, error) {
		request, err := http.NewRequestWithContext(ctx, http.MethodPost, carrierURL+"/bookings",
			strings.NewReader(order.Address))
		if err != nil {
			return "", err
		}
		request.Header.Set("Idempotency-Key", order.ID)

		response, err := web.Do(request)
		if err != nil {
			return "", err
		}
		defer response.Body.Close()
		if response.StatusCode != http.StatusCreated {
			return "", fmt.Errorf("the carrier answered %s", response.Status)
		}
		return response.Header.Get("Location"), nil
	}).Retry(10)

// [end:tasks]

var ChargeCard = orcher.Task("charge_card",
	func(ctx orcher.TaskContext, order Order) (string, error) { return "ch_" + order.ID, nil })

var SendConfirmation = orcher.Task("send_confirmation",
	func(ctx orcher.TaskContext, booking string) (string, error) { return "sent", nil })

// [start:workflow]
var FulfillOrder = orcher.Workflow("fulfill_order",
	func(ctx *orcher.WorkflowContext, order Order) (string, error) {
		if _, err := ctx.ExecuteTask(ChargeCard, order).Get(); err != nil {
			return "", err
		}
		booking, err := ctx.ExecuteTask(BookCarrier, order).Get()
		if err != nil {
			return "", err
		}
		return ctx.ExecuteTask(SendConfirmation, booking).Get()
	})

// [end:workflow]

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	if err := run(ctx); err != nil {
		log.Fatal(err)
	}
}
