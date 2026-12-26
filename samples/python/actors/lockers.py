"""A parcel locker station as an actor: content/guides/core/actors/index.mdx."""

from datetime import timedelta

from orcher import Client, actor, operation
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
