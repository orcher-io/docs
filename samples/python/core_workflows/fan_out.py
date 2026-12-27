"""Many tasks at once: content/guides/patterns/fan-out-fan-in/index.mdx."""

import asyncio

from orcher import TaskContext, TaskError, WorkflowContext, task, workflow


@task(name="list_customers", retry=10)
async def list_customers(ctx: TaskContext, month: str) -> list[str]:
    # Read the IDs of the customers to bill from your database.
    return ["maria", "daniel", "sofia", "kim", "no-money"]


@task(name="create_invoice", retry=10)
async def create_invoice(ctx: TaskContext, customer: str, month: str) -> str:
    # Add up what the customer used, and save the invoice under this ID.
    # A second try finds the invoice and leaves it as it is.
    return f"{month}-{customer}"


@task(name="pay_invoice", retry=5)
async def pay_invoice(ctx: TaskContext, invoice_id: str) -> None:
    # Charge the card. Send the invoice ID along, so that nobody pays twice.
    if invoice_id.endswith("no-money"):
        raise RuntimeError("card declined")
    print(f"{invoice_id} paid")


@task(name="tell_finance", retry=10)
async def tell_finance(ctx: TaskContext, text: str) -> None:
    # Send an email to the finance team.
    print(text)


# [start:billing]
@workflow(name="month_end_billing")
async def month_end_billing(ctx: WorkflowContext, month: str) -> list[str]:
    customers = await ctx.execute_task(list_customers, month=month)

    # 1. Fan out: make every invoice at once. Fan in: wait for all of them.
    invoices = await asyncio.gather(
        *(ctx.execute_task(create_invoice, customer=c, month=month) for c in customers)
    )

    # 2. Nobody is charged until the finance team has looked at the invoices.
    await ctx.execute_task(tell_finance, text=f"{month}: {len(invoices)} invoices are ready")
    await ctx.wait_for_event("approved")

    # 3. Fan out again: charge every customer at once.
    unpaid = []

    async def pay(invoice: str) -> None:
        try:
            await ctx.execute_task(pay_invoice, invoice_id=invoice)
        except TaskError:
            # A customer who can't pay doesn't stop the others.
            unpaid.append(invoice)

    await asyncio.gather(*(pay(invoice) for invoice in invoices))

    await ctx.execute_task(tell_finance, text=f"{month}: unpaid {unpaid}")
    return unpaid
# [end:billing]
