"""A workflow that tells its progress: content/guides/core/state-management/index.mdx."""

from typing import Any

from orcher import Client, TaskContext, WorkflowContext, task, workflow


# [start:workflow]
@task(name="import_product")
async def import_product(ctx: TaskContext, product_id: str) -> None:
    # Fetch the product and save it here.
    print(f"imported {product_id}")


@workflow(name="import_products")
async def import_products(ctx: WorkflowContext, product_ids: list[str]) -> int:
    done = 0
    ctx.register_query_handler("progress", lambda _: {"done": done, "total": len(product_ids)})

    for product_id in product_ids:
        await ctx.execute_task(import_product, product_id=product_id)
        done += 1
    return done
# [end:workflow]


# [start:ask]
async def show_progress(client: Client, workflow_id: str) -> None:
    handle = client.get_workflow_handle(workflow_id)
    progress: Any = await handle.query("progress")
    print(f"{progress['done']} of {progress['total']}")
# [end:ask]
