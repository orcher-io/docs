"""Looking at a workflow from outside: content/guides/core/workflows/lifecycle.mdx."""

# [start:status]
from orcher import Client, WorkflowStatus


async def show_order(client: Client, workflow_id: str) -> None:
    handle = client.get_workflow_handle(workflow_id)
    run = await handle.describe()

    print(f"status: {run.status.name}")
    if run.status == WorkflowStatus.RUNNING:
        print(f"waiting for: {run.pending_tasks} tasks, {run.pending_timers} timers")
# [end:status]
