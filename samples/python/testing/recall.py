"""The workflow under test in content/guides/sdk/python/testing.mdx."""

# [start:workflow]
import asyncio
from datetime import timedelta

from orcher import TaskContext, TaskError, WorkflowContext, task, workflow


@task(name="stop_sales", retry=10)
async def stop_sales(ctx: TaskContext, batch: str) -> None:
    ...  # Block the batch at every checkout.


@task(name="order_lab_test", retry=3)
async def order_lab_test(ctx: TaskContext, batch: str) -> str:
    return f"lab-{batch}"  # Send a sample to the laboratory.


@task(name="call_shop", retry=5)
async def call_shop(ctx: TaskContext, batch: str, shop: str) -> int:
    return 0  # Ask the shop to clear its shelves. Returns the number of jars.


@workflow(name="clear_shop")
async def clear_shop(ctx: WorkflowContext, batch: str, shop: str) -> int:
    jars: int = await ctx.execute_task(call_shop, batch=batch, shop=shop)
    return jars


@workflow(name="recall")
async def recall(ctx: WorkflowContext, batch: str, shops: list[str]) -> str:
    status = "waiting for the laboratory"
    ctx.register_query_handler("status", lambda _ctx: status)

    await ctx.execute_task(stop_sales, batch=batch)
    try:
        await ctx.execute_task(order_lab_test, batch=batch)
        safe = await ctx.wait_for_event_with_timeout("lab_result", timedelta(days=3))
    except (TaskError, TimeoutError):
        safe = False  # No answer counts as dangerous.

    if safe:
        return "nothing found"

    status = "clearing the shops"
    jars = await asyncio.gather(
        *(ctx.execute_child_workflow("clear_shop", args=(batch, shop)) for shop in shops)
    )
    return f"{sum(jars)} jars back"
# [end:workflow]
