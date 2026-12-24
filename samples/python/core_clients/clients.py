"""Code outside a workflow that drives one, shown in content/guides/core/ and patterns/parent-child/."""

from orcher import Client, ClientConfig


# [start:approve]
async def approve_order() -> None:
    async with Client(ClientConfig(server_url="http://localhost:50051")) as client:
        # Start the approval workflow
        handle = await client.start_workflow(
            "order_approval",
            workflow_id="approval-order_123",
            task_queue="orders",
            args=("order_123",),
        )
        print(f"Workflow started: {handle.workflow_id}")

        # Later: send the approval event (e.g. from a REST API handler)
        await handle.send_event("approve", {
            "approved": True,
            "approver": "manager@company.com",
            "reason": "Approved by manager",
        })

        # Wait for the workflow to complete
        result = await handle.result()
        print(f"Workflow completed: {result}")
# [end:approve]


# [start:query]
async def check_order_status(client: Client, workflow_id: str) -> None:
    handle = await client.get_workflow(workflow_id)

    # Query registered handlers by name
    status = await handle.query("get_status")
    progress = await handle.query("get_progress")

    print(f"Workflow status: {status}")
    print(f"Progress: {progress['percentage']}%")
# [end:query]


# [start:start-parent]
async def start_parent(client: Client) -> None:
    order = {
        "id": "ord-123",
        "customer_id": "cust-456",
        "items": ["item-1", "item-2"],
        "total": 99.99,
    }

    handle = await client.start_workflow(
        "process_order", workflow_id="ord-123", task_queue="orders", args=(order,)
    )
    print(f"Order processing started: {handle.workflow_id}")

    result = await handle.result()
    print(f"Order result: {result}")
# [end:start-parent]


# [start:tree]
async def print_tree(client: Client, parent_id: str, child_ids: list[str]) -> None:
    """Print the state of a parent and of the children it started.

    The caller knows the children's ids because it chose them when it started them.
    """
    parent = await client.get_workflow(parent_id)
    print(f"{parent_id}: {(await parent.status()).name}")

    for child_id in child_ids:
        child = await client.get_workflow(child_id)
        print(f"  {child_id}: {(await child.status()).name}")
# [end:tree]
