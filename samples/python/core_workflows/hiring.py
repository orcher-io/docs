"""A process that takes weeks: content/guides/patterns/long-running/index.mdx."""

from datetime import timedelta

from orcher import TaskContext, WorkflowContext, task, workflow


@task(name="tell", retry=20)
async def tell(ctx: TaskContext, to: str, text: str) -> None:
    # Send an email, or a message in your office chat.
    print(f"to the {to}: {text}")


@task(name="order_laptop", retry=20)
async def order_laptop(ctx: TaskContext, name: str, model: str) -> None:
    # Use the name as the order reference, so that a second try doesn't order twice.
    print(f"ordered for {name}: {model}")


@task(name="days_until_start", retry=20)
async def days_until_start(ctx: TaskContext, name: str) -> int:
    # Read the start date from your HR system. Return the days until then.
    return 21


@task(name="create_accounts", retry=20)
async def create_accounts(ctx: TaskContext, name: str) -> None:
    # Create the email address, and give access to your tools.
    print(f"accounts created for {name}")


# [start:hire]
@workflow(name="new_hire")
async def new_hire(ctx: WorkflowContext, name: str) -> str:
    # 1. Send the contract, and remind the new hire every 5 days.
    for text in ("Please sign your contract", "We still need your signature", "Last reminder"):
        await ctx.execute_task(tell, to="new hire", text=text)
        try:
            await ctx.wait_for_event_with_timeout("signed", timedelta(days=5))
            break
        except TimeoutError:
            pass
    else:
        return "not signed"

    # 2. Ask the manager which laptop to order. After 2 days, ask the department head.
    laptop = "standard"
    for person in ("manager", "department head"):
        await ctx.execute_task(tell, to=person, text=f"Which laptop does {name} need?")
        try:
            laptop = await ctx.wait_for_event_with_timeout("laptop", timedelta(days=2))
            break
        except TimeoutError:
            pass
    await ctx.execute_task(order_laptop, name=name, model=laptop)

    # 3. Sleep until the first day.
    days = await ctx.execute_task(days_until_start, name=name)
    await ctx.sleep(timedelta(days=days))
    await ctx.execute_task(create_accounts, name=name)

    # 4. A month later, remind the manager to talk to them.
    await ctx.sleep(timedelta(days=30))
    reminder = f"{name} started a month ago. How is it going?"
    await ctx.execute_task(tell, to="manager", text=reminder)
    return "settled in"
# [end:hire]
