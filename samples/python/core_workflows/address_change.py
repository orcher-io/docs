"""An update that can be refused: content/guides/core/state-management/index.mdx."""

from datetime import timedelta

from orcher import Client, TaskContext, WorkflowContext, task, workflow
from orcher.errors import OrcherError


# [start:workflow]
@task(name="hand_to_courier", retry=10)
async def hand_to_courier(ctx: TaskContext, order_id: str, address: str) -> str:
    # Print the label and hand the parcel over here.
    return f"{order_id} goes to {address}"


@workflow(name="deliver_order")
async def deliver_order(ctx: WorkflowContext, order_id: str, address: str) -> str:
    is_packed = False

    def change_address(_: WorkflowContext, wanted: str) -> str:
        nonlocal address
        # Check first. An error here refuses the update.
        if is_packed:
            raise ValueError("the parcel is already packed")
        if not wanted.strip():
            raise ValueError("an address is needed")
        # Then change the state.
        address = wanted
        return address

    ctx.register_update_handler("change_address", change_address)

    try:
        await ctx.wait_for_event_with_timeout("packed", timedelta(days=2))
    except TimeoutError:
        return "not packed in time"

    is_packed = True
    return str(await ctx.execute_task(hand_to_courier, order_id=order_id, address=address))
# [end:workflow]


# [start:ask]
# Your website calls this when the customer changes the address.
async def change_address(client: Client, workflow_id: str, address: str) -> str:
    handle = client.get_workflow_handle(workflow_id)
    try:
        return f"It now goes to {await handle.update('change_address', address)}"
    except OrcherError as error:
        # The workflow goes on as if nobody had asked.
        return f"Not changed: {error}"


# Your warehouse calls this.
async def parcel_packed(client: Client, workflow_id: str) -> None:
    await client.get_workflow_handle(workflow_id).send_event("packed")
# [end:ask]
