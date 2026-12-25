"""Handling a task that fails: content/guides/core/error-handling/index.mdx."""

from orcher import TaskContext, TaskError, WorkflowContext, task, workflow


# [start:handle]
class CardDeclined(Exception):
    non_retryable = True


@task(name="charge_customer", retry=5)
async def charge_customer(ctx: TaskContext, card: str) -> str:
    # Call your payment provider here. A network error is tried again.
    if card == "expired":
        raise CardDeclined("the card has expired")
    return f"paid with {card}"


@workflow(name="pay_order")
async def pay_order(ctx: WorkflowContext, card: str) -> str:
    try:
        return str(await ctx.execute_task(charge_customer, card=card))
    except TaskError as error:
        if error.error_type == "CardDeclined":
            return "ask for another card"
        raise
# [end:handle]
