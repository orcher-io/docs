"""Uses of events: content/guides/core/events/patterns.mdx."""

from datetime import timedelta

from orcher import TaskContext, WorkflowContext, task, workflow


# [start:callback]
@task(name="open_payment")
async def open_payment(ctx: TaskContext, reference: str) -> str:
    # Open the payment at your provider, with this reference.
    return f"pay_{reference}"


@task(name="look_up_payment")
async def look_up_payment(ctx: TaskContext, payment_id: str) -> bool:
    # Ask the provider if this payment was paid.
    print(f"no webhook for {payment_id}")
    return False


@workflow(name="collect_payment")
async def collect_payment(ctx: WorkflowContext, order_id: str) -> str:
    # The provider puts the reference in its webhook, so your handler knows
    # which workflow to send the event to.
    payment_id = await ctx.execute_task(open_payment, reference=ctx.info.workflow_id)

    try:
        paid = await ctx.wait_for_event_with_timeout("payment_settled", timedelta(minutes=15))
    except TimeoutError:
        # No webhook came. That doesn't mean that nobody paid, so ask.
        paid = await ctx.execute_task(look_up_payment, payment_id=payment_id)
    return "paid" if paid else "not paid"
# [end:callback]


# [start:control]
@task(name="import_batch")
async def import_batch(ctx: TaskContext, batch: int) -> None:
    print(f"importing batch {batch}")


@workflow(name="import_all")
async def import_all(ctx: WorkflowContext, batches: int) -> str:
    for batch in range(batches):
        try:
            control = await ctx.wait_for_event_with_timeout("control", timedelta(milliseconds=100))
        except TimeoutError:
            control = None
        if control == "pause":
            while await ctx.wait_for_event("control") != "resume":
                pass

        await ctx.execute_task(import_batch, batch=batch)
    return f"{batches} batches imported"
# [end:control]
