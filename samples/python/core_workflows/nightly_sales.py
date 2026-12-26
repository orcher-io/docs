"""Loading data every night: content/guides/use-cases/data-processing/index.mdx."""

import asyncio
from datetime import timedelta

from orcher import TaskContext, TaskError, WorkflowContext, task, workflow


@task(name="list_shops", retry=10)
async def list_shops(ctx: TaskContext, day: str) -> dict:
    # The schedule always says "yesterday". Look up which date that is, and
    # read from your database which shops were open.
    if day == "yesterday":
        day = "2026-12-25"
    return {"day": day, "shops": ["oslo", "bergen", "paris", "lagos"]}


# [start:load]
@task(name="load_shop", retry=5)
async def load_shop(ctx: TaskContext, day: str, shop: str) -> None:
    if shop == "lagos":
        raise RuntimeError("the file has no prices")
    # In one database transaction:
    # 1. Delete the rows of this shop and day from the draft table.
    # 2. Copy the rows of the file into the draft table.
    # 3. Put rows that make no sense, such as a price below zero, into a
    #    table of their own, so that someone can look at them.
    print(f"{day} {shop}: loaded")
# [end:load]


@task(name="tell_data_team", retry=10)
async def tell_data_team(ctx: TaskContext, text: str) -> None:
    # Send a message to the people who can repair a file.
    print(text)


@task(name="publish_day", retry=10)
async def publish_day(ctx: TaskContext, day: str) -> None:
    # Copy the day from the draft table to the table that the buyers see.
    # Replace what is there for this day, in one database transaction.
    print(f"{day}: published")


@task(name="tell_buyers", retry=10)
async def tell_buyers(ctx: TaskContext, text: str) -> None:
    # Send an email to the buyers.
    print(text)


# [start:nightly]
@workflow(name="nightly_sales")
async def nightly_sales(ctx: WorkflowContext, day: str) -> list[str]:
    night = await ctx.execute_task(list_shops, day=day)
    day = night["day"]

    # 1. Load the files of all shops at the same time.
    missing = await load_shops(ctx, day, night["shops"])

    # 2. Some files are broken. Give the data team two hours to repair them,
    #    and then load only those again.
    if missing:
        await ctx.execute_task(tell_data_team, text=f"{day}: please repair the files of {missing}")
        try:
            await ctx.wait_for_event_with_timeout("repaired", timedelta(hours=2))
        except TimeoutError:
            pass
        missing = await load_shops(ctx, day, missing)

    # 3. Only now do the buyers see the new day, all shops at once.
    await ctx.execute_task(publish_day, day=day)
    text = f"{day}: the sales are ready, missing shops: {missing}"
    await ctx.execute_task(tell_buyers, text=text)
    return missing


async def load_shops(ctx: WorkflowContext, day: str, shops: list[str]) -> list[str]:
    """Loads the files of these shops, and returns the shops that failed."""

    async def load(shop: str) -> bool:
        try:
            await ctx.execute_task(load_shop, day=day, shop=shop)
            return True
        except TaskError:
            return False

    loaded = await asyncio.gather(*(load(shop) for shop in shops))
    return [shop for shop, ok in zip(shops, loaded) if not ok]
# [end:nightly]


# [start:sync]
@task(name="copy_changes", retry=10)
async def copy_changes(ctx: TaskContext, position: int) -> int:
    # Read the price changes after this position from the main database, and
    # save them in the shops' database. Return the position of the last one,
    # or the same position if nothing has changed.
    print(f"prices: copied the changes after {position}")
    return position + 1


@workflow(name="sync_prices")
async def sync_prices(ctx: WorkflowContext, position: int) -> None:
    for _ in range(288):
        position = await ctx.execute_task(copy_changes, position=position)
        await ctx.sleep(timedelta(minutes=5))

    # After a day, go on in a new run with an empty journal.
    ctx.restart_fresh(position)
# [end:sync]


# [start:move]
@task(name="copy_batch", retry=10)
async def copy_batch(ctx: TaskContext, last_id: int) -> int:
    # Copy the next 10,000 rows with an ID above this one, in the order of
    # their IDs. Leave out rows that are already there. Return the last ID,
    # or the same ID if no rows are left.
    print(f"old sales: copied the rows after {last_id}")
    return min(last_id + 10_000, 35_000)


@workflow(name="move_old_sales")
async def move_old_sales(ctx: WorkflowContext, last_id: int) -> int:
    for _ in range(1000):
        next_id = await ctx.execute_task(copy_batch, last_id=last_id)
        if next_id == last_id:
            return last_id
        last_id = next_id

    # After 1,000 batches, go on in a new run with an empty journal.
    ctx.restart_fresh(last_id)
    return last_id
# [end:move]
