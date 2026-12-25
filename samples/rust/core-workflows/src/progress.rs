// A workflow that tells its progress: content/guides/core/state-management/index.mdx.

// [start:workflow]
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

use orcher_sdk::prelude::*;

#[derive(Serialize, Deserialize)]
pub struct Progress {
    pub done: usize,
    pub total: usize,
}

#[task]
async fn import_product(_ctx: TaskContext, product_id: String) -> Result<()> {
    // Fetch the product and save it here.
    println!("imported {product_id}");
    Ok(())
}

#[workflow]
async fn import_products(ctx: WorkflowContext, product_ids: Vec<String>) -> Result<usize> {
    let total = product_ids.len();
    let done = Arc::new(AtomicUsize::new(0));

    let counter = done.clone();
    ctx.register_query_handler("progress", move || Progress {
        done: counter.load(Ordering::Relaxed),
        total,
    });

    for product_id in product_ids {
        let _: () = ctx.execute_task(import_product, product_id).await?;
        done.fetch_add(1, Ordering::Relaxed);
    }
    Ok(total)
}
// [end:workflow]

// [start:ask]
pub async fn show_progress(client: &Client, workflow_id: &str) -> Result<()> {
    let handle = client.get_workflow_handle(workflow_id).await?;
    let progress: Progress = handle.query("progress", ()).await?;
    println!("{} of {}", progress.done, progress.total);
    Ok(())
}
// [end:ask]
