"""One order, four teams: content/guides/use-cases/distributed-systems/index.mdx."""

import asyncio
from datetime import timedelta

from orcher import TaskContext, TaskError, WorkflowContext, task, workflow


@task(name="update_system", retry=10)
async def update_system(ctx: TaskContext, text: str) -> None:
    # Call the team's own system here. A real team has a task for each call.
    print(text)


# [start:connect]
@workflow(name="connect_office")
async def connect_office(ctx: WorkflowContext, office: str) -> str:
    # 1. The network team reserves a line to the building.
    line = await ctx.execute_child_workflow("reserve_line", args=(office,)).task_queue("network")

    # 2. The warehouse and the technicians work at the same time, for days.
    router = await ctx.start_child_workflow("ship_router", args=(office,)).task_queue("warehouse")
    visit = await (
        ctx.start_child_workflow("send_technician", args=(office,))
        .workflow_id(f"{office}-visit")
        .task_queue("technicians")
    )
    await router.result()
    answer = await visit.result()

    # 3. The line can't be built: give back what the teams did so far.
    if answer == "impossible":
        await ctx.execute_child_workflow("take_back_router", args=(office,)).task_queue("warehouse")
        await ctx.execute_child_workflow("release_line", args=(line,)).task_queue("network")
        return "cancelled"

    # 4. The office is online, so the customer starts to pay.
    await ctx.execute_child_workflow("start_billing", args=(office,)).task_queue("billing")
    return "online"
# [end:connect]


# [start:visit]
@workflow(name="send_technician")
async def send_technician(ctx: WorkflowContext, office: str) -> str:
    while True:
        await ctx.execute_task(update_system, text=f"{office}: book a technician")

        # The technician's app sends "online" or "impossible" after the visit.
        try:
            return str(await ctx.wait_for_event_with_timeout("visited", timedelta(days=7)))
        except TimeoutError:
            pass  # Nobody went there for a week, so book again.
# [end:visit]


@workflow(name="reserve_line")
async def reserve_line(ctx: WorkflowContext, office: str) -> str:
    line = f"line-{office}"
    await ctx.execute_task(update_system, text=f"{line}: reserved")
    return line


@workflow(name="release_line")
async def release_line(ctx: WorkflowContext, line: str) -> None:
    await ctx.execute_task(update_system, text=f"{line}: released")


@workflow(name="ship_router")
async def ship_router(ctx: WorkflowContext, office: str) -> None:
    await ctx.execute_task(update_system, text=f"{office}: router sent")


@workflow(name="take_back_router")
async def take_back_router(ctx: WorkflowContext, office: str) -> None:
    await ctx.execute_task(update_system, text=f"{office}: router picked up")


@workflow(name="start_billing")
async def start_billing(ctx: WorkflowContext, office: str) -> None:
    await ctx.execute_task(update_system, text=f"{office}: billing started")


# [start:release]
@task(name="install_version", retry=3)
async def install_version(ctx: TaskContext, region: str, version: str) -> None:
    # Install the version in this region, and check that it answers.
    if version == "broken" and region == "asia":
        raise RuntimeError("no answer")
    print(f"{region}: installed {version}")


@task(name="restore_version", retry=10)
async def restore_version(ctx: TaskContext, region: str) -> None:
    # Bring back the version that ran in this region before.
    print(f"{region}: back on the old version")


@workflow(name="release_version")
async def release_version(ctx: WorkflowContext, version: str) -> str:
    regions = ["europe", "america", "asia"]

    # 1. Install the version in all regions at the same time.
    async def install(region: str) -> bool:
        try:
            await ctx.execute_task(install_version, region=region, version=version)
            return True
        except TaskError:
            return False

    if all(await asyncio.gather(*(install(region) for region in regions))):
        return "released"

    # 2. One region failed, so all of them go back to the old version.
    await asyncio.gather(*(ctx.execute_task(restore_version, region=r) for r in regions))
    return "undone"
# [end:release]
