"""The basic shapes of a workflow: content/guides/core/workflows/patterns.mdx."""

import asyncio

from orcher import TaskContext, WorkflowContext, task, workflow


@task(name="take_payment", retry=3)
async def take_payment(ctx: TaskContext, order_id: str) -> str:
    print(f"take_payment {order_id}")
    return f"pay_{order_id}"


@task(name="ship_order", retry=3)
async def ship_order(ctx: TaskContext, reference: str) -> str:
    print(f"ship_order {reference}")
    return f"track_{reference}"


@task(name="check_stock", retry=3)
async def check_stock(ctx: TaskContext, order_id: str) -> bool:
    print(f"check_stock {order_id}")
    return not order_id.startswith("none")


@task(name="check_address", retry=3)
async def check_address(ctx: TaskContext, order_id: str) -> bool:
    print(f"check_address {order_id}")
    return True


@task(name="tell_customer", retry=3)
async def tell_customer(ctx: TaskContext, message: str) -> None:
    print(f"tell_customer {message}")


# [start:sequence]
@workflow(name="pay_then_ship")
async def pay_then_ship(ctx: WorkflowContext, order_id: str) -> str:
    payment_id = await ctx.execute_task(take_payment, order_id=order_id)
    tracking = await ctx.execute_task(ship_order, reference=payment_id)
    return str(tracking)
# [end:sequence]


# [start:parallel]
@workflow(name="check_order")
async def check_order(ctx: WorkflowContext, order_id: str) -> bool:
    # Both tasks start now. This waits until both are done.
    in_stock, address_ok = await asyncio.gather(
        ctx.execute_task(check_stock, order_id=order_id),
        ctx.execute_task(check_address, order_id=order_id),
    )
    return bool(in_stock and address_ok)
# [end:parallel]


# [start:branch]
@workflow(name="ship_if_in_stock")
async def ship_if_in_stock(ctx: WorkflowContext, order_id: str) -> str:
    in_stock = await ctx.execute_task(check_stock, order_id=order_id)
    if in_stock:
        return str(await ctx.execute_task(ship_order, reference=order_id))
    await ctx.execute_task(tell_customer, message=f"{order_id} is delayed")
    return "delayed"
# [end:branch]


# [start:loop]
@workflow(name="ship_all")
async def ship_all(ctx: WorkflowContext, order_ids: list[str]) -> list[str]:
    shipped = []
    for order_id in order_ids:
        # The next order waits until this one is done.
        tracking = await ctx.execute_task(ship_order, reference=order_id)
        shipped.append(str(tracking))
    return shipped
# [end:loop]


# [start:failure]
from orcher import TaskError


@task(name="charge_saved_card", retry=3)
async def charge_saved_card(ctx: TaskContext, order_id: str) -> str:
    # Call your payment provider here.
    raise RuntimeError(f"no card for {order_id}")


@workflow(name="charge_or_ask")
async def charge_or_ask(ctx: WorkflowContext, order_id: str) -> str:
    try:
        return str(await ctx.execute_task(charge_saved_card, order_id=order_id))
    except TaskError:
        # All three attempts failed.
        await ctx.execute_task(tell_customer, message=f"please pay for {order_id}")
        return "asked for another card"
# [end:failure]


# [start:wait]
from datetime import timedelta


@workflow(name="refund_if_approved")
async def refund_if_approved(ctx: WorkflowContext, order_id: str) -> str:
    try:
        approved = await ctx.wait_for_event_with_timeout("refund_approved", timedelta(days=3))
    except TimeoutError:
        # Nobody answered in three days.
        await ctx.execute_task(tell_customer, message=f"your refund for {order_id} is delayed")
        return "no answer"
    return "refunded" if approved else "declined"
# [end:wait]
