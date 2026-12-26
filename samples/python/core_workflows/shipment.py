"""Following a shipment by its updates: content/guides/use-cases/event-driven/index.mdx."""

from datetime import timedelta

from orcher import Client, TaskContext, WorkflowContext, task, workflow


@task(name="ask_carrier", retry=10)
async def ask_carrier(ctx: TaskContext, shipment_id: str) -> None:
    # Open a case with the carrier: where is this box?
    print(f"{shipment_id}: asked the carrier")


@task(name="send_customs_papers", retry=10)
async def send_customs_papers(ctx: TaskContext, shipment_id: str) -> None:
    # Send the permits for this shipment to the customs office.
    print(f"{shipment_id}: sent the papers to customs")


@task(name="send_new_box", retry=10)
async def send_new_box(ctx: TaskContext, shipment_id: str) -> None:
    # Order a new box. Send the shipment ID along, so that a second try
    # doesn't order two.
    print(f"{shipment_id}: ordered a new box")


@task(name="release_vaccines", retry=10)
async def release_vaccines(ctx: TaskContext, shipment_id: str) -> None:
    # Tell the hospital that these vaccines are safe to use.
    print(f"{shipment_id}: safe to use")


# [start:track]
@workflow(name="track_shipment")
async def track_shipment(ctx: WorkflowContext, shipment_id: str) -> str:
    seen: set[str] = set()
    silent = 0

    while silent < 3:
        try:
            update = await ctx.wait_for_event_with_timeout("update", timedelta(hours=12))
        except TimeoutError:
            # Nothing for half a day: ask where the box is, and go on waiting.
            silent += 1
            await ctx.execute_task(ask_carrier, shipment_id=shipment_id)
            continue
        silent = 0

        # The same update can come twice. Skip the second one.
        if update["id"] in seen:
            continue
        seen.add(update["id"])

        if update["kind"] == "held_at_customs":
            await ctx.execute_task(send_customs_papers, shipment_id=shipment_id)
        elif update["kind"] == "too_warm":
            await ctx.execute_task(send_new_box, shipment_id=shipment_id)
            return "spoiled"
        elif update["kind"] == "delivered":
            await ctx.execute_task(release_vaccines, shipment_id=shipment_id)
            return "delivered"
        # Other updates only show that the box is on its way.

    await ctx.execute_task(send_new_box, shipment_id=shipment_id)
    return "lost"
# [end:track]


# [start:receive]
async def receive_update(client: Client, shipment_id: str, update: dict[str, str]) -> None:
    """Your web server calls this for every message from the carrier or the box."""
    handle = client.get_workflow_handle(shipment_id)
    await handle.send_event("update", update)
# [end:receive]


@task(name="hold_transfer", retry=10)
async def hold_transfer(ctx: TaskContext, transfer_id: str) -> None:
    # Tell the payment system to keep this money back.
    print(f"{transfer_id}: held")


@task(name="warn_customer", retry=10)
async def warn_customer(ctx: TaskContext, account: str) -> None:
    # Call the number that was on file before the password changed.
    print(f"{account}: warned the customer")


# [start:watch]
@workflow(name="watch_account")
async def watch_account(ctx: WorkflowContext, account: str) -> str:
    """Your website starts this when the password of an account changes."""
    while True:
        try:
            transfer = await ctx.wait_for_event_with_timeout("transfer", timedelta(hours=1))
        except TimeoutError:
            # An hour without a transfer: nothing to worry about.
            return "fine"

        if transfer["amount"] > 5000:
            await ctx.execute_task(hold_transfer, transfer_id=transfer["id"])
            await ctx.execute_task(warn_customer, account=account)
            return "held"
# [end:watch]
