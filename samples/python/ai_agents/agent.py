"""An agent with model calls in tasks and a human approval:
content/guides/use-cases/ai-agents.mdx."""

from datetime import timedelta

from orcher import RetryPolicy, TaskContext, WorkflowContext, task, workflow


async def call_model(prompt: str) -> str:
    # Send the prompt to your model provider here and return its answer.
    return f"A reply to: {prompt}"


# [start:agent]
# A failed call is retried: up to five attempts in all, a second before the
# first retry and twice as long before each one after.
@task(name="draft_reply", retry_policy=RetryPolicy(max_attempts=5))
async def draft_reply(ctx: TaskContext, ticket_id: str) -> str:
    return await call_model(f"draft a reply to {ticket_id}")


# A tool with a side effect.
@task(name="send_reply", retry_policy=RetryPolicy(max_attempts=3))
async def send_reply(ctx: TaskContext, ticket_id: str, reply: str) -> str:
    # Send the email here.
    return f"sent the reply to {ticket_id}"


@workflow(name="support-agent")
async def support_agent(ctx: WorkflowContext, ticket_id: str) -> str:
    draft = await ctx.execute_task(draft_reply, ticket_id=ticket_id)

    # Wait for a person to approve the draft. The engine keeps the wait and its
    # deadline, so no worker has to stay up for it.
    try:
        reviewer = await ctx.wait_for_event_with_timeout("approve", timedelta(hours=24))
    except TimeoutError:
        return f"no approval for {ticket_id}; the reply was not sent"

    sent = await ctx.execute_task(send_reply, ticket_id=ticket_id, reply=draft)
    return f"{sent}, approved by {reviewer}"
# [end:agent]
