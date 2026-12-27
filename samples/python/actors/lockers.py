"""A parcel locker station as an actor: content/guides/core/actors/index.mdx."""

from datetime import timedelta

from orcher import (
    Client,
    ClientConfig,
    TaskContext,
    WorkflowContext,
    actor,
    operation,
    task,
    workflow,
)
from orcher.actor import ActorContext, OperationMode, SharedActorContext

# [start:define]
DOORS = 40


@actor(name="LockerStation")
class LockerStation:
    @operation()
    async def assign(self, ctx: ActorContext, parcel: str) -> int:
        """Gives the parcel a free door. 0 means that the station is full."""
        doors: dict[str, int] = await ctx.state.get("doors") or {}
        if parcel in doors:
            return doors[parcel]  # The courier's phone asked twice
        taken = set(doors.values())
        door = next((d for d in range(1, DOORS + 1) if d not in taken), 0)
        if door:
            doors[parcel] = door
            await ctx.state.set("doors", doors)
        return door

    @operation()
    async def collect(self, ctx: ActorContext, parcel: str) -> bool:
        doors: dict[str, int] = await ctx.state.get("doors") or {}
        if doors.pop(parcel, None) is None:
            return False
        await ctx.state.set("doors", doors)
        return True

    @operation(mode=OperationMode.SHARED)
    async def free(self, ctx: SharedActorContext) -> int:
        doors: dict[str, int] = await ctx.state.get("doors") or {}
        return DOORS - len(doors)
# [end:define]


# [start:call]
async def deliver(client: Client, parcel: str) -> int:
    station = client.actor(LockerStation, "oslo-central-17")
    door: int = await station.invoke("assign", parcel, timeout=timedelta(seconds=10))
    return door
# [end:call]


# [start:state]
@actor(name="LockerRepairs")
class LockerRepairs:
    @operation()
    async def report(self, ctx: ActorContext, door: int, problem: str) -> None:
        await ctx.state.set(f"door:{door}", problem)

    @operation()
    async def repaired(self, ctx: ActorContext, door: int) -> bool:
        return await ctx.state.delete(f"door:{door}")  # False if there was no report

    @operation(mode=OperationMode.SHARED)
    async def open(self, ctx: SharedActorContext) -> list[str]:
        return await ctx.state.list("door:")
# [end:state]


# [start:workflow]
@task(name="assign_door")
async def assign_door(ctx: TaskContext, parcel: str) -> int:
    async with Client(ClientConfig(server_url="http://localhost:50051")) as client:
        door: int = await client.actor(LockerStation, "oslo-central-17").invoke("assign", parcel)
    return door


@workflow(name="deliver_parcel")
async def deliver_parcel(ctx: WorkflowContext, parcel: str) -> str:
    door = await ctx.execute_task(assign_door, parcel=parcel)
    if door == 0:
        return "take it to another station"
    return f"door {door}"
# [end:workflow]
