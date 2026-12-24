"""Task options and long tasks: content/guides/core/tasks/configuration.mdx."""

# [start:define]
from datetime import timedelta

from orcher import RetryPolicy, TaskContext, WorkflowContext, task, workflow


@task(
    name="build_report",
    retry_policy=RetryPolicy(
        max_attempts=5,
        initial_interval=timedelta(seconds=2),
        max_interval=timedelta(seconds=60),
        backoff_coefficient=2.0,
    ),
    timeout=600.0,
)
async def build_report(ctx: TaskContext, month: str) -> str:
    print(f"attempt {ctx.attempt} for {month}")
    # Build the report here.
    return f"reports/{month}.pdf"
# [end:define]


# [start:call]
@workflow(name="preview_report")
async def preview_report(ctx: WorkflowContext, month: str) -> str:
    path = await ctx.execute_task(
        build_report,
        month=month,
        timeout=timedelta(seconds=30),
        queue_timeout=timedelta(seconds=10),
    )
    return str(path)
# [end:call]


# [start:long]
@task(name="import_rows", timeout=3600.0)
async def import_rows(ctx: TaskContext, rows: list[str]) -> int:
    for done, row in enumerate(rows, start=1):
        # Stops the task here once it has been cancelled.
        ctx.cancellation_token.raise_if_cancelled()
        # Write the row here.
        print(f"row {row}")
        await ctx.heartbeat({"done": done})
    return len(rows)
# [end:long]
