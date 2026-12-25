"""Rate limits that tasks share: content/guides/core/tasks/rate-limits.mdx."""

from dataclasses import dataclass

# [start:call]
from orcher import TaskContext, WorkflowContext, task, workflow


@workflow(name="answer")
async def answer(ctx: WorkflowContext, question: str) -> str:
    # About 4 characters are one token, and the reply takes up to 500.
    expected = len(question) // 4 + 500
    return str(
        await ctx.execute_task(ask_model, prompt=question).rate_limit("openai", cost=expected)
    )
# [end:call]


@dataclass
class Reply:
    status: int
    retry_after: int
    text: str
    total_tokens: int


async def call_provider(prompt: str) -> Reply:
    return Reply(200, 0, f"You asked: {prompt}", 120)


# [start:task]
from datetime import timedelta

from orcher.errors import RateLimitedError


@task(name="ask_model")
async def ask_model(ctx: TaskContext, prompt: str) -> str:
    reply = await call_provider(prompt)
    if reply.status == 429:
        raise RateLimitedError(timedelta(seconds=reply.retry_after), "the provider is busy")

    ctx.record_rate_limit_use(reply.total_tokens)
    return reply.text
# [end:task]
