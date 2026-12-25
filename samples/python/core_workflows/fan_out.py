"""Many tasks at once: content/guides/patterns/fan-out-fan-in/index.mdx."""

# [start:invoices]
import asyncio

from orcher import TaskContext, TaskError, WorkflowContext, task, workflow


@task(name="send_invoice", retry=3)
async def send_invoice(ctx: TaskContext, customer: str) -> None:
    # Send the invoice here.
    if "@" not in customer:
        raise ValueError(f"{customer} is not an address")


@workflow(name="send_invoices")
async def send_invoices(ctx: WorkflowContext, customers: list[str]) -> list[str]:
    failed = []

    async def send(customer: str) -> None:
        try:
            await ctx.execute_task(send_invoice, customer=customer)
        except TaskError:
            failed.append(customer)

    # Fan out: start every task. Fan in: wait until all have ended.
    await asyncio.gather(*(send(customer) for customer in customers))
    return failed
# [end:invoices]
