"""Streams of an actor: content/guides/sdk/python/actors.mdx."""

# [start:stream]
from orcher import Client, actor, operation
from orcher.actor import ActorContext


@actor(name="Chat")
class Chat:
    @operation()
    async def say(self, ctx: ActorContext, message: str) -> int:
        for word in ("You", "said", message):
            await ctx.stream("replies").write(word)
        return int(await ctx.state.update("messages", lambda n: (n or 0) + 1))


async def listen(client: Client) -> None:
    async for chunk in client.actor(Chat, "room-1").stream("replies"):
        print(chunk.value)
# [end:stream]
