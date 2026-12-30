//! The worker of a food delivery company: content/guides/operations/workers/creating-a-worker.mdx.

// [start:worker]
use orcher_sdk::prelude::*;
use std::sync::Arc;
use tokio::signal::unix::{signal, SignalKind};

// [end:worker]
#[task(retry = 5)]
async fn pay_meal(_ctx: TaskContext, order_id: String) -> Result<()> {
    // Call your payment provider here, with the order ID as the idempotency key.
    println!("{order_id}: meal paid");
    Ok(())
}

#[task(retry = 10)]
async fn tell_restaurant(_ctx: TaskContext, order_id: String) -> Result<()> {
    println!("{order_id}: restaurant told");
    Ok(())
}

#[task(retry = 10)]
async fn send_courier(_ctx: TaskContext, order_id: String) -> Result<()> {
    println!("{order_id}: courier sent");
    Ok(())
}

// [start:worker]
#[workflow]
async fn deliver_meal(ctx: WorkflowContext, order_id: String) -> Result<()> {
    let _: () = ctx.execute_task(pay_meal, order_id.clone()).await?;
    let _: () = ctx.execute_task(tell_restaurant, order_id.clone()).await?;
    ctx.execute_task(send_courier, order_id).await
}

pub async fn run_meal_worker() -> Result<()> {
    let url = std::env::var("ORCHER_SERVER_URL").unwrap_or("http://localhost:50051".to_string());
    let worker = Worker::builder()
        .server_url(url)
        .task_queue("meals")
        .build()
        .await?;
    let worker = Arc::new(worker);

    // When this program is asked to stop, finish the work in hand first.
    let mut stop = signal(SignalKind::terminate())?;
    let stopping = worker.clone();
    tokio::spawn(async move {
        stop.recv().await;
        stopping.shutdown();
    });

    // Take work until then.
    worker.run().await
}
// [end:worker]
