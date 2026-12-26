"""Undoing finished steps: content/guides/patterns/saga/index.mdx."""

from functools import partial

from orcher import Saga, TaskContext, WorkflowContext, task, workflow


@task(name="hold_payment", retry=5)
async def hold_payment(ctx: TaskContext, order_id: str) -> None:
    # Ask the bank to set the money aside, with the order ID as the reference.
    print(f"{order_id}: payment held")


@task(name="capture_payment", retry=5)
async def capture_payment(ctx: TaskContext, order_id: str) -> None:
    # Take the money that is on hold.
    print(f"{order_id}: payment taken")


@task(name="cancel_payment", retry=20)
async def cancel_payment(ctx: TaskContext, order_id: str) -> None:
    # Look up the payment by order ID. Release the hold, or refund the money
    # if it was taken. If there is no payment, that's fine.
    print(f"{order_id}: payment cancelled")


# [start:stock]
@task(name="reserve_stock", retry=5)
async def reserve_stock(ctx: TaskContext, order_id: str, seller: str) -> None:
    # Ask the seller to reserve the items, and send the order ID along.
    if seller == "sold-out":
        raise RuntimeError("sold out")
    print(f"{order_id}: stock reserved at {seller}")


@task(name="release_stock", retry=20)
async def release_stock(ctx: TaskContext, order_id: str, seller: str) -> None:
    # Release by order ID. If nothing is reserved, that's fine.
    print(f"{order_id}: stock released at {seller}")
# [end:stock]


@task(name="book_courier", retry=5)
async def book_courier(ctx: TaskContext, order_id: str, seller: str) -> None:
    print(f"{order_id}: courier booked for {seller}")


@task(name="cancel_courier", retry=20)
async def cancel_courier(ctx: TaskContext, order_id: str, seller: str) -> None:
    print(f"{order_id}: courier cancelled for {seller}")


# [start:saga]
@workflow(name="marketplace_order")
async def marketplace_order(ctx: WorkflowContext, order_id: str, sellers: list[str]) -> str:
    saga = Saga()
    run = ctx.execute_task
    try:
        # 1. Set the money aside. First say how to undo the step, then do it.
        saga.add_compensation(partial(run, cancel_payment, order_id=order_id))
        await run(hold_payment, order_id=order_id)

        # 2. Every seller reserves the items, and gets a courier.
        for seller in sellers:
            saga.add_compensation(partial(run, release_stock, order_id=order_id, seller=seller))
            await run(reserve_stock, order_id=order_id, seller=seller)

            saga.add_compensation(partial(run, cancel_courier, order_id=order_id, seller=seller))
            await run(book_courier, order_id=order_id, seller=seller)

        # 3. Everything is in place. Take the money.
        await run(capture_payment, order_id=order_id)
    except Exception:
        # A step failed for good. Undo the ones before it, newest first.
        await saga.compensate()
        raise

    saga.commit()
    return "ordered"
# [end:saga]
