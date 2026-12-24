"""A task whose logic is a plain function: content/guides/core/tasks/testing.mdx."""

# [start:define]
from orcher import TaskContext, WorkflowContext, task, workflow


def receipt_text(name: str, cents: int) -> str:
    """The logic: an ordinary function that needs nothing from Orcher."""
    return f"Thanks, {name}. You paid ${cents // 100}.{cents % 100:02}."


@task(name="send_receipt")
async def send_receipt(ctx: TaskContext, name: str, cents: int) -> str:
    text = receipt_text(name, cents)
    # Send the text here, and return the message's ID.
    print(text)
    return "msg_1"


@workflow(name="finish_order")
async def finish_order(ctx: WorkflowContext, name: str, cents: int) -> str:
    message_id = await ctx.execute_task(send_receipt, name=name, cents=cents)
    return f"done, {message_id}"
# [end:define]
