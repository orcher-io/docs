"""A workflow that runs for two weeks: content/guides/patterns/long-running/index.mdx."""

# [start:trial]
from datetime import timedelta

from orcher import TaskContext, WorkflowContext, task, workflow


@task(name="send_email", retry=5)
async def send_email(ctx: TaskContext, to: str, text: str) -> None:
    # Send the email here.
    print(f"to {to}: {text}")


@task(name="close_trial", retry=20)
async def close_trial(ctx: TaskContext, address: str) -> None:
    # Move the account to the free plan here.
    print(f"trial of {address} closed")


MESSAGES = [
    ("Welcome! Your trial lasts 14 days.", 7),
    ("You have a week left.", 6),
    ("Your trial ends tomorrow.", 1),
]


@workflow(name="free_trial")
async def free_trial(ctx: WorkflowContext, address: str) -> str:
    for text, days in MESSAGES:
        await ctx.execute_task(send_email, to=address, text=text)

        # Wait until the customer picks a plan, or the days have passed.
        try:
            plan: str = await ctx.wait_for_event_with_timeout("upgraded", timedelta(days=days))
            return plan
        except TimeoutError:
            pass

    await ctx.execute_task(close_trial, address=address)
    return "free"
# [end:trial]
