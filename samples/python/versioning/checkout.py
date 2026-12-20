"""A workflow changed with ctx.patched: content/guides/core/journaling/versioning.mdx."""

from orcher import TaskContext, WorkflowContext, task, workflow


@task(name="check-fraud")
async def check_fraud(ctx: TaskContext, order_id: str) -> bool:
    # Call your fraud service here.
    return bool(order_id)


@task(name="charge")
async def charge(ctx: TaskContext, order_id: str) -> str:
    # Call your payment provider here.
    return f"ch_{order_id}"


# [start:patched]
@workflow(name="checkout")
async def checkout(ctx: WorkflowContext, order_id: str) -> str:
    # New: screen the order before charging it. Runs that were already
    # past this point when the change shipped keep the old path.
    if ctx.patched("fraud-check"):
        await ctx.execute_task(check_fraud, order_id=order_id)
    receipt: str = await ctx.execute_task(charge, order_id=order_id)
    return receipt
# [end:patched]
