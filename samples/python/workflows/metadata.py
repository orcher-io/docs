"""Workflow metadata: content/guides/sdk/python/workflows.mdx."""

from orcher import WorkflowContext, workflow


# [start:metadata]
@workflow(name="describe-self")
async def describe_self(ctx: WorkflowContext) -> dict:
    return {
        "workflow_id": ctx.workflow_id,
        "run_id": ctx.run_id,
        "type": ctx.workflow_type,
        "queue": ctx.task_queue,
        "namespace": ctx.namespace,
    }
# [end:metadata]
