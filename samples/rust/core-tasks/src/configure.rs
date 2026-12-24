//! Task options, options for one call, and long tasks.

// [start:define]
use orcher_sdk::prelude::*;

#[task(
    retry_policy(
        max_attempts = 5,
        initial_interval = 2,
        max_interval = 60,
        backoff_coefficient = 2.0
    ),
    timeout = 600
)]
pub async fn build_report(ctx: TaskContext, month: String) -> Result<String> {
    println!("attempt {} for {month}", ctx.attempt());
    // Build the report here.
    Ok(format!("reports/{month}.pdf"))
}
// [end:define]

// [start:call]
use std::time::Duration;

#[workflow]
async fn preview_report(ctx: WorkflowContext, month: String) -> Result<String> {
    ctx.execute_task(build_report, month)
        .timeout(Duration::from_secs(30))
        .queue_timeout(Duration::from_secs(10))
        .await
}
// [end:call]

// [start:long]
use orcher_sdk::error::TaskError;

#[task(timeout_mins = 60)]
pub async fn import_rows(ctx: TaskContext, rows: Vec<String>) -> Result<usize> {
    for (done, row) in rows.iter().enumerate() {
        if ctx.is_cancelled() {
            // Clean up here, then stop.
            return Err(TaskError::Canceled.into());
        }
        // Write the row here.
        println!("row {row}");
        ctx.heartbeat_with_details(Some(done + 1)).await?;
    }
    Ok(rows.len())
}
// [end:long]
