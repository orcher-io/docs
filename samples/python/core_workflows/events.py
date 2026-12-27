"""Waiting for events: content/guides/core/events/receiving-events.mdx."""

from orcher import Client, TaskContext, WorkflowContext, task, workflow


# [start:wait]
@workflow(name="approve_expense")
async def approve_expense(ctx: WorkflowContext, expense_id: str) -> str:
    decision = await ctx.wait_for_event("decision")

    if not decision["approved"]:
        return f"{expense_id} rejected by {decision['by']}"
    return f"{expense_id} approved by {decision['by']}"
# [end:wait]


# [start:send]
async def send_decision(client: Client, workflow_id: str) -> None:
    handle = client.get_workflow_handle(workflow_id)
    await handle.send_event("decision", {"approved": True, "by": "maria"})
# [end:send]


# [start:chain]
@workflow(name="approve_large_expense")
async def approve_large_expense(ctx: WorkflowContext, expense_id: str) -> str:
    for name in ("manager_decision", "finance_decision"):
        decision = await ctx.wait_for_event(name)
        if not decision["approved"]:
            return f"{expense_id} rejected by {decision['by']}"
    return f"{expense_id} approved"
# [end:chain]


# [start:child]
@task(name="charge_order")
async def charge_order(ctx: TaskContext, order_id: str) -> str:
    return f"ch_{order_id}"


@workflow(name="prepare_order")
async def prepare_order(ctx: WorkflowContext, order_id: str) -> str:
    # Reserve the stock here, then hold the parcel until the money is in.
    charge_id = await ctx.wait_for_event("paid")
    return f"{order_id} sent, paid with {charge_id}"


@workflow(name="sell_order")
async def sell_order(ctx: WorkflowContext, order_id: str) -> str:
    # Starting the child doesn't wait for it, so both go on side by side.
    child = await ctx.start_child_workflow("prepare_order", args=(order_id,))

    charge_id = await ctx.execute_task(charge_order, order_id=order_id)
    await child.send_event("paid", charge_id)

    return str(await child.result())
# [end:child]
