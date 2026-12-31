"""Step 5 of the quickstart: the task `ship` fails twice, and is retried."""

from orcher import TaskContext, task


# [start:ship]
@task(name="ship")
async def ship(ctx: TaskContext, order_id: str) -> str:
    if ctx.attempt < 3:
        print(f"attempt {ctx.attempt} to ship {order_id} failed", flush=True)
        raise RuntimeError("the carrier doesn't answer")
    print(f"shipped {order_id}", flush=True)
    return f"shipped {order_id}"
# [end:ship]
