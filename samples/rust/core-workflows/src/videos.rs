//! A long job behind an upload: content/guides/use-cases/background-tasks/index.mdx.
use orcher_sdk::prelude::*;
use std::time::Duration;

#[task(retry = 5)]
async fn check_video(_ctx: TaskContext, video_id: String) -> Result<bool> {
    // Ask your moderation service. True means that a person must look at it.
    Ok(video_id.contains("odd"))
}

// [start:convert]
#[derive(Serialize, Deserialize)]
struct Conversion {
    video_id: String,
    height: u32,
}

#[task(retry = 5, timeout_mins = 180)]
async fn convert(_ctx: TaskContext, job: Conversion) -> Result<()> {
    // Read the video from your storage, convert it, and save the new file.
    println!("{} converted to {}p", job.video_id, job.height);
    Ok(())
}
// [end:convert]

#[derive(Serialize, Deserialize)]
struct SubtitleOrder {
    video_id: String,
    reply_to: String,
}

#[task(retry = 20)]
async fn order_subtitles(_ctx: TaskContext, order: SubtitleOrder) -> Result<()> {
    // Send the order. The service calls your webhook with `reply_to` when it is done.
    println!("subtitles ordered for {}", order.reply_to);
    Ok(())
}

#[derive(Serialize, Deserialize)]
struct Publication {
    video_id: String,
    subtitles: Option<String>,
}

#[task(retry = 20)]
async fn publish(_ctx: TaskContext, video: Publication) -> Result<()> {
    // Show the video on your website.
    println!(
        "{} published, subtitles {:?}",
        video.video_id, video.subtitles
    );
    Ok(())
}

#[task(retry = 20)]
async fn delete_files(_ctx: TaskContext, video_id: String) -> Result<()> {
    // Delete the files from your storage, and tell the uploader.
    println!("{video_id} deleted");
    Ok(())
}

// [start:job]
const DAY: Duration = Duration::from_secs(24 * 60 * 60);

#[workflow]
async fn publish_video(ctx: WorkflowContext, video_id: String) -> Result<String> {
    // 1. A model checks the video. If it isn't sure, a person decides.
    let unsure: bool = ctx.execute_task(check_video, video_id.clone()).await?;
    if unsure {
        let approved: Option<bool> = ctx.wait_for_event_with_timeout("review", DAY * 2).await?;
        if approved != Some(true) {
            let _: () = ctx.execute_task(delete_files, video_id).await?;
            return Ok("rejected".to_string());
        }
    }

    // 2. Convert to three sizes at the same time. Each can take hours.
    let sizes = [1080, 720, 480].map(|height| {
        let video_id = video_id.clone();
        ctx.execute_task::<_, _, ()>(convert, Conversion { video_id, height })
    });
    futures::future::try_join_all(sizes).await?;

    // 3. Another company writes the subtitles, and calls you when they are done.
    let order = SubtitleOrder {
        video_id: video_id.clone(),
        reply_to: ctx.workflow_id().to_string(),
    };
    let _: () = ctx.execute_task(order_subtitles, order).await?;
    let subtitles: Option<String> = ctx.wait_for_event_with_timeout("subtitles", DAY).await?;

    // 4. Publish, without subtitles if they didn't come in a day.
    let video = Publication {
        video_id,
        subtitles,
    };
    let _: () = ctx.execute_task(publish, video).await?;
    Ok("published".to_string())
}
// [end:job]

// [start:start]
use orcher_sdk::client::StartWorkflowOptions;

// Call this when the upload is complete.
pub async fn video_uploaded(client: &Client, video_id: &str) -> Result<()> {
    client
        .start_workflow_with_options(
            "publish_video",
            video_id,
            StartWorkflowOptions::new("videos").with_workflow_id(format!("video-{video_id}")),
        )
        .await?;
    Ok(()) // Don't wait for the result. Answer the user.
}
// [end:start]
