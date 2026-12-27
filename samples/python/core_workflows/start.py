"""Starting the first workflow: content/guides/core/workflows/getting-started.mdx."""

# [start:start]
import asyncio

from orcher import Client, ClientConfig


async def main() -> None:
    async with Client(ClientConfig(server_url="http://localhost:50051")) as client:
        handle = await client.start_workflow(
            "process_order",
            workflow_id="order-42",
            task_queue="orders",
            args=({"order_id": "42", "email": "maria@example.com"},),
        )
        print(f"charged: {await handle.result()}")


asyncio.run(main())
# [end:start]
