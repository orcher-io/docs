"""Work after the response: content/guides/use-cases/background-tasks/index.mdx."""

# [start:job]
from orcher import TaskContext, WorkflowContext, task, workflow


@task(name="make_thumbnail", retry=5)
async def make_thumbnail(ctx: TaskContext, photo_id: str) -> str:
    # Read the photo from your storage, and save a small copy next to it.
    return f"{photo_id}-small.jpg"


@task(name="show_photo", retry=5)
async def show_photo(ctx: TaskContext, thumbnail: str) -> None:
    # Mark the photo as ready in your database.
    print(f"{thumbnail} is ready")


@workflow(name="process_photo")
async def process_photo(ctx: WorkflowContext, photo_id: str) -> None:
    thumbnail = await ctx.execute_task(make_thumbnail, photo_id=photo_id)
    await ctx.execute_task(show_photo, thumbnail=thumbnail)
# [end:job]


# [start:start]
from orcher import Client


# Call this from the handler of your upload request.
async def photo_uploaded(client: Client, photo_id: str) -> None:
    await client.start_workflow(
        "process_photo",
        workflow_id=f"photo-{photo_id}",
        task_queue="photos",
        args=(photo_id,),
    )
    # Don't wait for the result. Answer the user.
# [end:start]
