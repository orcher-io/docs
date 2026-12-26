"""Telling errors apart by code: content/guides/core/error-handling/error-codes.mdx."""

# [start:start]
from orcher import Client, ErrorCode, OrcherError


async def place_order(client: Client, order_id: str, email: str) -> str:
    try:
        await client.start_workflow(
            "process_order",
            workflow_id=f"order-{order_id}",
            task_queue="orders",
            args=(order_id, email),
        )
    except OrcherError as error:
        if error.code == ErrorCode.WORKFLOW_ALREADY_EXISTS:
            return "order already placed"
        raise
    return "order placed"
# [end:start]
