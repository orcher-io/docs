//! Looking at a workflow from outside: content/guides/core/workflows/lifecycle.mdx.

// [start:status]
use orcher_sdk::prelude::*;

pub async fn show_order(client: &Client, workflow_id: &str) -> Result<()> {
    let handle = client.get_workflow_handle(workflow_id).await?;
    let run = handle.describe().await?;

    println!("status: {:?}", run.status);
    if run.status.is_running() {
        println!(
            "waiting for: {} tasks, {} timers",
            run.pending_tasks, run.pending_timers
        );
    }
    Ok(())
}
// [end:status]
