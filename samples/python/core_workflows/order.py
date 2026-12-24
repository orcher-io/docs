"""The first workflow a reader writes: content/guides/core/workflows/getting-started.mdx."""

# [start:define]
from orcher import TaskContext, WorkflowContext, task, workflow


@task(name="charge_card", retry_policy={"max_attempts": 3})
async def charge_card(ctx: TaskContext, order_id: str) -> str:
    # Call your payment provider here.
    return f"ch_{order_id}"


@task(name="send_receipt", retry_policy={"max_attempts": 3})
async def send_receipt(ctx: TaskContext, email: str) -> None:
    # Send the email here.
    print(f"receipt sent to {email}")


@workflow(name="process_order")
async def process_order(ctx: WorkflowContext, order_id: str, email: str) -> str:
    charge_id = await ctx.execute_task(charge_card, order_id=order_id)

    # If the worker crashes here, the card isn't charged again.
    await ctx.execute_task(send_receipt, email=email)
    return str(charge_id)
# [end:define]
