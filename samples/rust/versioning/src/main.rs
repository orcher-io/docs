//! A workflow changed with `ctx.patched`, and a test that replays open runs
//! against it, for content/guides/core/journaling/versioning.mdx.

use orcher_sdk::prelude::*;

#[task]
async fn check_fraud(_ctx: TaskContext, order_id: String) -> Result<bool> {
    // Call your fraud service here.
    Ok(!order_id.is_empty())
}

#[task]
async fn charge(_ctx: TaskContext, order_id: String) -> Result<String> {
    // Call your payment provider here.
    Ok(format!("ch_{order_id}"))
}

// [start:patched]
#[workflow(name = "checkout")]
async fn checkout(ctx: WorkflowContext, order_id: String) -> Result<String> {
    // New: screen the order before charging it. Runs that were already
    // past this point when the change shipped keep the old path.
    if ctx.patched("fraud-check") {
        let _: bool = ctx.execute_task(check_fraud, order_id.clone()).await?;
    }
    ctx.execute_task(charge, order_id).await
}
// [end:patched]

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<()> {
    let worker = Worker::builder()
        .server_url("http://localhost:50051")
        .task_queue("orders")
        .version_id("v1.5.0-0f1e2d")
        .build()
        .await?;
    worker.run().await
}

#[cfg(test)]
mod tests {
    // [start:replay]
    // Replays every run saved by `orcher workflow export --out histories`
    // against the workflows in this crate. No engine is needed.
    #[tokio::test]
    async fn open_runs_replay_on_this_code() -> orcher_sdk::Result<()> {
        let report = orcher_sdk::testing::replay_histories("histories").await?;
        report.assert_replays();
        Ok(())
    }
    // [end:replay]
}
