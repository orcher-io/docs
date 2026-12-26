//! Work after the response: content/guides/use-cases/background-tasks/index.mdx.

// [start:job]
use orcher_sdk::prelude::*;

#[task(retry = 5)]
async fn make_thumbnail(_ctx: TaskContext, photo_id: String) -> Result<String> {
    // Read the photo from your storage, and save a small copy next to it.
    Ok(format!("{photo_id}-small.jpg"))
}

#[task(retry = 5)]
async fn show_photo(_ctx: TaskContext, thumbnail: String) -> Result<()> {
    // Mark the photo as ready in your database.
    println!("{thumbnail} is ready");
    Ok(())
}

#[workflow]
async fn process_photo(ctx: WorkflowContext, photo_id: String) -> Result<()> {
    let thumbnail: String = ctx.execute_task(make_thumbnail, photo_id).await?;
    ctx.execute_task(show_photo, thumbnail).await
}
// [end:job]

// [start:start]
use orcher_sdk::client::StartWorkflowOptions;

// Call this from the handler of your upload request.
pub async fn photo_uploaded(client: &Client, photo_id: &str) -> Result<()> {
    client
        .start_workflow_with_options(
            "process_photo",
            photo_id,
            StartWorkflowOptions::new("photos").with_workflow_id(format!("photo-{photo_id}")),
        )
        .await?;
    Ok(()) // Don't wait for the result. Answer the user.
}
// [end:start]
