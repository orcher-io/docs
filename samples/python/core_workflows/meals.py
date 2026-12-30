"""The worker of a food delivery company: content/guides/operations/workers/creating-a-worker.mdx."""

# [start:worker]
import asyncio
import os
import signal

from orcher import TaskContext, Worker, WorkflowContext, task, workflow


# [end:worker]
@task(name="pay_meal", retry=5)
async def pay_meal(ctx: TaskContext, order_id: str) -> None:
    # Call your payment provider here, with the order ID as the idempotency key.
    print(f"{order_id}: meal paid")


@task(name="tell_restaurant", retry=10)
async def tell_restaurant(ctx: TaskContext, order_id: str) -> None:
    print(f"{order_id}: restaurant told")


@task(name="send_courier", retry=10)
async def send_courier(ctx: TaskContext, order_id: str) -> None:
    print(f"{order_id}: courier sent")


# [start:worker]
@workflow(name="deliver_meal")
async def deliver_meal(ctx: WorkflowContext, order_id: str) -> None:
    await ctx.execute_task(pay_meal, order_id=order_id)
    await ctx.execute_task(tell_restaurant, order_id=order_id)
    await ctx.execute_task(send_courier, order_id=order_id)


async def run_meal_worker() -> None:
    worker = (
        Worker.builder()
        .server_url(os.environ.get("ORCHER_SERVER_URL", "http://localhost:50051"))
        .task_queue("meals")
        .build()
    )

    # When this program is asked to stop, finish the work in hand first.
    loop = asyncio.get_running_loop()
    loop.add_signal_handler(signal.SIGTERM, lambda: asyncio.create_task(worker.shutdown()))

    # Take work until then.
    await worker.run()
# [end:worker]
