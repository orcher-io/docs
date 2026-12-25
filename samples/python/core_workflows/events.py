"""Waiting for events: content/guides/core/events/receiving-events.mdx."""

from orcher import Client, WorkflowContext, workflow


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
    handle = await client.get_workflow(workflow_id)
    await handle.send_event("decision", {"approved": True, "by": "ada"})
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
