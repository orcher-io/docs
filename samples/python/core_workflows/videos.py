"""A long job behind an upload: content/guides/use-cases/background-tasks/index.mdx."""

import asyncio
from datetime import timedelta

from orcher import Client, TaskContext, WorkflowContext, task, workflow


@task(name="check_video", retry=5)
async def check_video(ctx: TaskContext, video_id: str) -> bool:
    # Ask your moderation service. True means that a person must look at it.
    return "odd" in video_id


# [start:convert]
@task(name="convert", retry=5, timeout=3 * 60 * 60)
async def convert(ctx: TaskContext, video_id: str, height: int) -> None:
    # Read the video from your storage, convert it, and save the new file.
    print(f"{video_id} converted to {height}p")
# [end:convert]


@task(name="order_subtitles", retry=20)
async def order_subtitles(ctx: TaskContext, video_id: str, reply_to: str) -> None:
    # Send the order. The service calls your webhook with `reply_to` when it is done.
    print(f"subtitles ordered for {reply_to}")


@task(name="publish", retry=20)
async def publish(ctx: TaskContext, video_id: str, subtitles: str | None) -> None:
    # Show the video on your website.
    print(f"{video_id} published, subtitles {subtitles}")


@task(name="delete_files", retry=20)
async def delete_files(ctx: TaskContext, video_id: str) -> None:
    # Delete the files from your storage, and tell the uploader.
    print(f"{video_id} deleted")


# [start:job]
@workflow(name="publish_video")
async def publish_video(ctx: WorkflowContext, video_id: str) -> str:
    # 1. A model checks the video. If it isn't sure, a person decides.
    unsure = await ctx.execute_task(check_video, video_id=video_id)
    if unsure:
        try:
            approved = await ctx.wait_for_event_with_timeout("review", timedelta(days=2))
        except TimeoutError:
            approved = False
        if not approved:
            await ctx.execute_task(delete_files, video_id=video_id)
            return "rejected"

    # 2. Convert to three sizes at the same time. Each can take hours.
    await asyncio.gather(
        *(ctx.execute_task(convert, video_id=video_id, height=h) for h in (1080, 720, 480))
    )

    # 3. Another company writes the subtitles, and calls you when they are done.
    await ctx.execute_task(order_subtitles, video_id=video_id, reply_to=ctx.info.workflow_id)
    try:
        subtitles = await ctx.wait_for_event_with_timeout("subtitles", timedelta(days=1))
    except TimeoutError:
        subtitles = None

    # 4. Publish, without subtitles if they didn't come in a day.
    await ctx.execute_task(publish, video_id=video_id, subtitles=subtitles)
    return "published"
# [end:job]


# [start:start]
# Call this when the upload is complete.
async def video_uploaded(client: Client, video_id: str) -> None:
    await client.start_workflow(
        "publish_video",
        workflow_id=f"video-{video_id}",
        task_queue="videos",
        args=(video_id,),
    )
    # Don't wait for the result. Answer the user.
# [end:start]
