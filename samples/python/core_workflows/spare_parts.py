"""An agent that finds and orders a spare part: content/guides/use-cases/ai-agents.mdx."""

from datetime import timedelta
from typing import Any

from orcher import TaskContext, WorkflowContext, task, workflow


async def ask_your_model(notes: list[str]) -> dict[str, Any]:
    # Stands in for your model. Send it the notes and the list of steps it may choose.
    if len(notes) == 1 or notes[0].startswith("lost"):
        return {"action": "look_up", "text": "Who has this pump in stock?"}
    if notes[-1].startswith("Refused"):
        return {"action": "order", "text": "Sund, tomorrow", "cents": 90_000}
    return {"action": "order", "text": "Nord, today", "cents": 240_000}


# [start:model]
@task(name="choose_step", retry=5)
async def choose_step(ctx: TaskContext, notes: list[str]) -> dict[str, Any]:
    # The model reads all notes and answers with one step.
    step = await ask_your_model(notes)
    print(f"model: {step['action']} {step['text']}")
    ctx.record_usage(1200, 80).cost(0.0048, "USD")
    return step
# [end:model]


@task(name="look_up", retry=3)
async def look_up(ctx: TaskContext, question: str) -> str:
    # Search your suppliers here.
    print(f"looked up: {question}")
    return "Nord has it today for 2,400 euros. Sund has it tomorrow for 900."


@task(name="ask_manager", retry=10)
async def ask_manager(ctx: TaskContext, order_id: str, offer: str) -> None:
    # Send a message with two buttons here. They send the event with this order ID.
    print(f"{order_id}: please approve {offer}")


# [start:order]
@task(name="order_part", retry=10)
async def order_part(ctx: TaskContext, order_id: str, offer: str) -> str:
    # Send the order ID along, so that the supplier takes a second try for the same order.
    print(f"{order_id}: ordered from {offer}")
    return f"ordered from {offer}"
# [end:order]


# [start:agent]
@workflow(name="find_part")
async def find_part(ctx: WorkflowContext, problem: str) -> str:
    notes = [problem]

    for number in range(1, 31):
        # 1. The model reads the notes and chooses one step.
        step = await ctx.execute_task(choose_step, notes=notes)

        # 2. A question: find the answer, and let the model read it.
        if step["action"] == "look_up":
            notes.append(await ctx.execute_task(look_up, question=step["text"]))
            continue

        # 3. An order: over 1,000 euros, a manager must say yes within two hours.
        order_id = f"{ctx.workflow_id}-{number}"
        offer = str(step["text"])
        if step["cents"] > 100_000:
            await ctx.execute_task(ask_manager, order_id=order_id, offer=offer)
            try:
                approved = await ctx.wait_for_event_with_timeout(
                    f"approved-{order_id}", timedelta(hours=2)
                )
            except TimeoutError:
                approved = False
            if not approved:
                notes.append(f"Refused by the manager: {offer}")
                continue
        return str(await ctx.execute_task(order_part, order_id=order_id, offer=offer))

    return "a person must take over"
# [end:agent]
