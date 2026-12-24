"""The actor that actor_worker.py serves."""

from orcher import actor, operation
from orcher.actor import ActorContext


@actor(name="ShoppingCart")
class ShoppingCart:
    @operation()
    async def clear(self, ctx: ActorContext) -> None:
        await ctx.state.clear_all()
