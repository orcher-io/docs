"""A long agent loop with bounded history and a progress query:
content/guides/use-cases/ai-agents.mdx."""

from typing import Any

from orcher import RetryPolicy, TaskContext, WorkflowContext, task, workflow


# [start:tasks]
@task(name="next_step", retry_policy=RetryPolicy(max_attempts=5))
async def next_step(ctx: TaskContext, goal: str, notes: list[str]) -> dict[str, Any]:
    # Ask your model for the next tool call, or for the final answer.
    if len(notes) >= 2:
        return {"done": True, "answer": f"answer to {goal}"}
    return {"done": False, "tool": "search", "query": f"{goal} ({len(notes)})"}


@task(name="run_tool", retry_policy=RetryPolicy(max_attempts=3))
async def run_tool(ctx: TaskContext, tool: str, query: str) -> str:
    # Run the tool here: a search, a database query, an API call.
    return f"{tool} results for {query}"


@task(name="summarize", retry_policy=RetryPolicy(max_attempts=5))
async def summarize(ctx: TaskContext, goal: str, notes: list[str]) -> str:
    # Ask your model to condense the notes into what the next steps need.
    return f"{len(notes)} notes on {goal}"
# [end:tasks]


# [start:loop]
# Steps in one run before it starts over with a summary.
STEPS_PER_RUN = 50


@workflow(name="research")
async def research(
    ctx: WorkflowContext, goal: str, summary: str | None = None, steps: int = 0
) -> str | None:
    # A restarted run starts from the summary instead of every earlier note.
    notes = [summary] if summary else []

    # Clients read this with handle.query("progress").
    ctx.set_state("steps", steps)
    ctx.register_query_handler(
        "progress", lambda qctx: {"steps": qctx.get_state("steps", 0)}
    )

    for _ in range(STEPS_PER_RUN):
        step = await ctx.execute_task(next_step, goal=goal, notes=notes)
        if step["done"]:
            answer: str = step["answer"]
            return answer
        found = await ctx.execute_task(run_tool, tool=step["tool"], query=step["query"])
        notes.append(found)
        steps += 1
        ctx.set_state("steps", steps)

    # Carry on in a new run of the same workflow id, with an empty history.
    # The dict becomes the new run's arguments.
    summary = await ctx.execute_task(summarize, goal=goal, notes=notes)
    ctx.restart_fresh({"goal": goal, "summary": summary, "steps": steps})
    return None
# [end:loop]
