"""A worker that serves an actor: content/guides/core/actors/using-actors.mdx."""

# [start:actor-worker]
import asyncio

from orcher import Worker

import shopping_cart  # noqa: F401  (importing registers its @actor)


async def main() -> None:
    worker = (
        Worker.builder()
        .server_url("http://localhost:50051")
        .task_queue("carts")
        .build()
    )
    await worker.run()


if __name__ == "__main__":
    asyncio.run(main())
# [end:actor-worker]
