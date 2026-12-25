"""Streams and model usage: content/guides/core/tasks/streams.mdx."""

from collections.abc import AsyncIterator

# [start:write]
from orcher import TaskContext, task


@task(name="write_answer")
async def write_answer(ctx: TaskContext, prompt: str) -> str:
    answer = ""
    async for token in generate(prompt):
        await ctx.stream("tokens").write(token)
        answer += token

    # Take these numbers from the provider's reply.
    ctx.record_usage(120, 40).finish_reason("stop").cost(0.0041, "USD")
    return answer
# [end:write]


async def generate(prompt: str) -> AsyncIterator[str]:
    """Stands for a call to a model."""
    for token in ("You", " asked: ", prompt):
        yield token


# [start:read]
from orcher import WorkflowHandle


async def show_answer(handle: WorkflowHandle[str]) -> None:
    attempt = 1
    async for chunk in handle.stream("tokens"):
        if chunk.attempt != attempt:
            attempt = chunk.attempt
            print("\n(starting again)")
        print(chunk.value, end="", flush=True)
# [end:read]


# [start:resume]
async def read_on(handle: WorkflowHandle[str], offset: int) -> int:
    reader = handle.stream("tokens", offset=offset)
    for chunk in await reader.read():
        print(chunk.value, end="", flush=True)
    return reader.next_offset
# [end:resume]
