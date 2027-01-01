//! The samples for content/guides/sdk/rust/observability.mdx.
use std::sync::Arc;

use opentelemetry_sdk::trace::Sampler;
use orcher_sdk::interceptor::{LoggingInterceptor, TracingInterceptor};
use orcher_sdk::prelude::*;

#[allow(dead_code)]
async fn logged() -> Result<Worker> {
    // [start:logging]
    tracing_subscriber::fmt()
        .json()
        .with_env_filter("info")
        .init();

    let worker = Worker::builder()
        .server_url("http://localhost:50051")
        .task_queue("orders")
        .interceptor(LoggingInterceptor::new())
        .build()
        .await?;
    // [end:logging]
    Ok(worker)
}

// [start:setup]
use opentelemetry::{global, trace::TracerProvider};
use opentelemetry_otlp::{MetricExporter, SpanExporter};
use opentelemetry_sdk::propagation::TraceContextPropagator;
use opentelemetry_sdk::{metrics::SdkMeterProvider, trace::SdkTracerProvider};
use orcher_sdk::interceptor::otel::{MetricsInterceptor, RunIdGenerator};
use tracing_subscriber::{filter::LevelFilter, prelude::*, EnvFilter};

type AnyError = Box<dyn std::error::Error>;

struct Telemetry {
    traces: SdkTracerProvider,
    metrics: SdkMeterProvider,
}

impl Telemetry {
    /// Sends the program's traces and metrics to an OpenTelemetry collector,
    /// and prints its logs.
    fn start() -> std::result::Result<Self, AnyError> {
        let traces = SdkTracerProvider::builder()
            .with_id_generator(RunIdGenerator::new())
            .with_batch_exporter(SpanExporter::builder().with_http().build()?)
            .build();
        let metrics = SdkMeterProvider::builder()
            .with_periodic_exporter(MetricExporter::builder().with_http().build()?)
            .build();
        global::set_tracer_provider(traces.clone());
        global::set_meter_provider(metrics.clone());
        // Lets your tasks send the trace along with their calls.
        global::set_text_map_propagator(TraceContextPropagator::new());

        let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));
        let logs = tracing_subscriber::fmt::layer().with_filter(filter);
        let spans = tracing_opentelemetry::layer()
            .with_tracer(traces.tracer("orders"))
            .with_filter(LevelFilter::INFO);
        tracing_subscriber::registry().with(logs).with(spans).init();
        Ok(Self { traces, metrics })
    }

    /// Sends what is left.
    fn stop(self) -> std::result::Result<(), AnyError> {
        self.traces.shutdown()?;
        self.metrics.shutdown()?;
        Ok(())
    }
}
// [end:setup]

// [start:worker]
#[tokio::main]
async fn main() -> std::result::Result<(), AnyError> {
    let telemetry = Telemetry::start()?; // before the interceptors are made

    let worker = Worker::builder()
        .server_url("http://localhost:50051")
        .task_queue("orders")
        .interceptor(TracingInterceptor::new())
        .interceptor(MetricsInterceptor::new())
        .interceptor(LoggingInterceptor::new())
        .build()
        .await?;
    let worker = Arc::new(worker);

    let stopper = Arc::clone(&worker);
    tokio::spawn(async move {
        shutdown_signal().await;
        stopper.shutdown();
    });

    worker.run().await?; // returns once the worker has stopped
    telemetry.stop()
}
// [end:worker]

async fn shutdown_signal() {
    use tokio::signal::unix::{signal, SignalKind};
    let mut terminate = signal(SignalKind::terminate()).expect("a signal handler");
    tokio::select! {
        _ = tokio::signal::ctrl_c() => {}
        _ = terminate.recv() => {}
    }
}

#[allow(dead_code)]
fn some_runs() -> SdkTracerProvider {
    // [start:sampling]
    let traces = SdkTracerProvider::builder()
        .with_id_generator(RunIdGenerator::new())
        .with_sampler(Sampler::TraceIdRatioBased(0.1))
        // [end:sampling]
        .build();
    traces
}

#[derive(Clone, Serialize, Deserialize)]
struct Order {
    id: String,
    cents: i64,
    address: String,
}

// [start:tasks]
use opentelemetry_http::HeaderInjector;
use tracing_opentelemetry::OpenTelemetrySpanExt;

#[task(retry = 10)]
async fn book_carrier(_ctx: TaskContext, order: Order) -> Result<String> {
    call_carrier(&order).await.map_err(Error::Other)
}

/// One call to the carrier, in a span of its own.
#[tracing::instrument(skip_all, err)]
async fn call_carrier(order: &Order) -> std::result::Result<String, String> {
    // Send the trace along, as the `traceparent` header.
    let mut headers = reqwest::header::HeaderMap::new();
    let span = tracing::Span::current().context();
    global::get_text_map_propagator(|propagator| {
        propagator.inject_context(&span, &mut HeaderInjector(&mut headers));
    });

    let url = std::env::var("CARRIER_URL").map_err(|e| e.to_string())?;
    let response = reqwest::Client::new()
        .post(format!("{url}/bookings"))
        .headers(headers)
        .header("Idempotency-Key", &order.id)
        .body(order.address.clone())
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if response.status() != 201 {
        return Err(format!("the carrier answered {}", response.status()));
    }
    response.text().await.map_err(|e| e.to_string())
}
// [end:tasks]

#[task]
async fn charge_card(_ctx: TaskContext, order: Order) -> Result<String> {
    Ok(format!("ch_{}", order.id))
}

#[task]
async fn send_confirmation(_ctx: TaskContext, _booking: String) -> Result<String> {
    Ok("sent".to_string())
}

// [start:workflow]
#[workflow]
async fn fulfill_order(ctx: WorkflowContext, order: Order) -> Result<String> {
    let _charge: String = ctx.execute_task(charge_card, order.clone()).await?;
    let booking: String = ctx.execute_task(book_carrier, order).await?;
    ctx.execute_task(send_confirmation, booking).await
}
// [end:workflow]
