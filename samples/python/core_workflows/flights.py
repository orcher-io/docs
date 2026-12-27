"""A storm closes an airport: content/guides/patterns/parent-child/index.mdx."""

from datetime import timedelta

from orcher import TaskContext, WorkflowContext, WorkflowError, task, workflow


@task(name="list_bookings", retry=10)
async def list_bookings(ctx: TaskContext, flight: str) -> list[str]:
    # Read them from your booking system.
    return [f"{flight}-maria", f"{flight}-daniel", f"{flight}-sofia", f"{flight}-no-phone"]


@task(name="find_plane", retry=10)
async def find_plane(ctx: TaskContext, flight: str) -> str:
    # Ask the planning system for a plane with enough seats.
    return f"{flight}B tomorrow at 08:00"


@task(name="send_text", retry=3)
async def send_text(ctx: TaskContext, booking: str, text: str) -> None:
    if booking.endswith("no-phone"):
        raise RuntimeError("this booking has no phone number")
    print(f"{booking}: {text}")


@task(name="book_seat", retry=10)
async def book_seat(ctx: TaskContext, booking: str, flight: str) -> None:
    print(f"{booking}: has a seat on {flight}")


@task(name="pay_back", retry=10)
async def pay_back(ctx: TaskContext, booking: str) -> None:
    # Send the booking along, so that the bank pays only once.
    print(f"{booking}: has the money back")


# [start:passenger]
@workflow(name="help_passenger")
async def help_passenger(ctx: WorkflowContext, booking: str) -> str:
    text = "Your flight is cancelled. We are looking for another one."
    await ctx.execute_task(send_text, booking=booking, text=text)

    # The parent sends this event as soon as it has found another plane.
    flight = await ctx.wait_for_event("new_flight")
    text = f"You can take {flight}. Is that fine, or do you want your money back?"
    await ctx.execute_task(send_text, booking=booking, text=text)

    # The answer comes from the airline's app. No answer means yes.
    try:
        answer = await ctx.wait_for_event_with_timeout("answer", timedelta(hours=3))
    except TimeoutError:
        answer = "yes"

    if answer == "refund":
        await ctx.execute_task(pay_back, booking=booking)
        return "refunded"
    await ctx.execute_task(book_seat, booking=booking, flight=flight)
    return "flying"
# [end:passenger]


# [start:flight]
@workflow(name="cancel_flight")
async def cancel_flight(ctx: WorkflowContext, flight: str) -> dict:
    # 1. Start a child for each booking. This doesn't wait for them to finish.
    children = {}
    for booking in await ctx.execute_task(list_bookings, flight=flight):
        children[booking] = await ctx.start_child_workflow(
            "help_passenger", args=(booking,)
        ).workflow_id(booking)

    # 2. Find another plane, and tell all the children about it.
    new_flight = await ctx.execute_task(find_plane, flight=flight)
    for child in children.values():
        await child.send_event("new_flight", new_flight)

    # 3. Wait for each child. One that failed doesn't stop the others.
    flying, refunded = 0, 0
    help = []  # bookings that a person has to look at
    for booking, child in children.items():
        try:
            if await child.result() == "flying":
                flying += 1
            else:
                refunded += 1
        except WorkflowError:
            help.append(booking)
    return {"flying": flying, "refunded": refunded, "help": help}
# [end:flight]


# [start:airport]
@workflow(name="close_airport")
async def close_airport(ctx: WorkflowContext, flights: list[str]) -> dict:
    # Start a child for each flight. Each of them starts its own children.
    children = {}
    for flight in flights:
        children[flight] = await ctx.start_child_workflow(
            "cancel_flight", args=(flight,)
        ).workflow_id(f"cancel-{flight}")

    # Add up the reports of all the flights.
    flying, refunded = 0, 0
    help = []  # bookings and flights that a person has to look at
    for flight, child in children.items():
        try:
            report = await child.result()
        except WorkflowError:
            help.append(flight)
            continue
        flying += report["flying"]
        refunded += report["refunded"]
        help += report["help"]
    return {"flying": flying, "refunded": refunded, "help": help}
# [end:airport]
