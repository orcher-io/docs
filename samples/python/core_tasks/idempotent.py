"""Tasks that are safe to run more than once: content/guides/core/tasks/idempotency.mdx."""

from orcher import TaskContext, WorkflowContext, task, workflow


class Provider:
    """Stands in for a payment provider's client."""

    async def charge(self, cents: int, key: str) -> str:
        print(f"charge {cents} with key {key}")
        return f"ch_{key}"

    async def find_payout(self, reference: str) -> str | None:
        print(f"look up {reference}")
        return None

    async def pay_out(self, cents: int, reference: str) -> str:
        print(f"pay out {cents} for {reference}")
        return f"po_{reference}"


provider = Provider()


# [start:key]
@task(name="charge_order", retry=5)
async def charge_order(ctx: TaskContext, order_id: str, cents: int) -> str:
    # The same on every attempt, because it comes from the order.
    key = f"order-{order_id}"
    return await provider.charge(cents, key)
# [end:key]


# [start:workflow-key]
@task(name="charge_once", retry=5)
async def charge_once(ctx: TaskContext, key: str, cents: int) -> str:
    return await provider.charge(cents, key)


@workflow(name="donate")
async def donate(ctx: WorkflowContext, cents: int) -> str:
    # The same each time this workflow is replayed.
    key = ctx.random.uuid()
    return str(await ctx.execute_task(charge_once, key=key, cents=cents))
# [end:workflow-key]


# [start:look-up]
@task(name="pay_seller", retry=5)
async def pay_seller(ctx: TaskContext, invoice_id: str, cents: int) -> str:
    # An earlier attempt may have paid and then lost its worker.
    payout_id = await provider.find_payout(invoice_id)
    if payout_id is not None:
        return payout_id
    return await provider.pay_out(cents, invoice_id)
# [end:look-up]
