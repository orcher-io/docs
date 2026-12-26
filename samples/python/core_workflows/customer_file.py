"""A customer imports a file: content/guides/learning/data-engineers/etl-pipelines.mdx."""

from datetime import timedelta

from orcher import TaskContext, TaskError, WorkflowContext, task, workflow

BATCH = 5_000


@task(name="check_file", retry=3, timeout=600.0)
async def check_file(ctx: TaskContext, file: str) -> dict:
    # Read the whole file once. Write the rows that can't be imported to a
    # second file, with the reason for each, so that the customer can see them.
    return {"rows": 23_000, "bad": 0 if file.startswith("clean") else 12}


# [start:batch]
@task(name="save_rows", retry=5)
async def save_rows(ctx: TaskContext, file: str, first: int) -> None:
    if "broken" in file and first == 10_000:
        raise RuntimeError("the database refuses these rows")
    # In one database transaction:
    # 1. Read the next 5,000 rows of the file, starting at this one.
    # 2. Save the good ones, each with the name of the file and its row number.
    #    Skip a row that is already there (ON CONFLICT DO NOTHING).
    print(f"{file}: saved from row {first}")
# [end:batch]


@task(name="remove_rows", retry=10)
async def remove_rows(ctx: TaskContext, file: str) -> None:
    # Delete every row that was saved with the name of this file.
    print(f"{file}: removed all rows")


@task(name="send_mail", retry=5)
async def send_mail(ctx: TaskContext, text: str) -> None:
    print(text)


# [start:import]
@workflow(name="import_file")
async def import_file(ctx: WorkflowContext, file: str) -> str:
    # 1. Check all rows before the first one is saved.
    check = await ctx.execute_task(check_file, file=file)
    total = check["rows"]
    done = 0
    ctx.register_query_handler("progress", lambda _: {"done": done, "total": total})

    # 2. Some rows are bad. Let the customer decide, for up to a week.
    if check["bad"] > 0:
        text = f"{file}: {check['bad']} rows can't be imported. Go on without them?"
        await ctx.execute_task(send_mail, text=text)
        try:
            answer = await ctx.wait_for_event_with_timeout("answer", timedelta(days=7))
        except TimeoutError:
            answer = "stop"
        if answer != "go on":
            return "stopped"

    # 3. Save the rows, one batch after the other.
    while done < total:
        try:
            await ctx.execute_task(save_rows, file=file, first=done)
        except TaskError:
            # Half an import helps nobody, so take back the other batches.
            await ctx.execute_task(remove_rows, file=file)
            await ctx.execute_task(send_mail, text=f"{file}: nothing was imported")
            return "failed"
        done = min(done + BATCH, total)

    # 4. It was the wrong file? The customer has a day to undo it.
    await ctx.execute_task(send_mail, text=f"{file}: done. You can undo it for a day.")
    try:
        await ctx.wait_for_event_with_timeout("undo", timedelta(days=1))
    except TimeoutError:
        return "imported"
    await ctx.execute_task(remove_rows, file=file)
    return "undone"
# [end:import]
