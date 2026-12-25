"""Undoing finished steps: content/guides/patterns/saga/index.mdx."""

# [start:saga]
from orcher import Saga, TaskContext, WorkflowContext, task, workflow


@task(name="book_hotel", retry=3)
async def book_hotel(ctx: TaskContext, trip_id: str) -> str:
    # Book the hotel here, and give the hotel your trip ID.
    return f"hotel for {trip_id}"


@task(name="cancel_hotel", retry=20)
async def cancel_hotel(ctx: TaskContext, trip_id: str) -> None:
    # Cancel by trip ID. If there is no such booking, that's fine.
    print(f"hotel cancelled for {trip_id}")


@task(name="book_flight", retry=3)
async def book_flight(ctx: TaskContext, trip_id: str) -> str:
    # Book the flight here.
    if trip_id == "full":
        raise RuntimeError("no seats left")
    return f"flight for {trip_id}"


@task(name="cancel_flight", retry=20)
async def cancel_flight(ctx: TaskContext, trip_id: str) -> None:
    print(f"flight cancelled for {trip_id}")


@workflow(name="book_trip")
async def book_trip(ctx: WorkflowContext, trip_id: str) -> list[str]:
    saga = Saga()
    try:
        # First say how to undo the step, then do it.
        saga.add_compensation(lambda: ctx.execute_task(cancel_hotel, trip_id=trip_id))
        hotel = await ctx.execute_task(book_hotel, trip_id=trip_id)

        saga.add_compensation(lambda: ctx.execute_task(cancel_flight, trip_id=trip_id))
        flight = await ctx.execute_task(book_flight, trip_id=trip_id)
    except Exception:
        # A step failed for good. Cancel the flight and then the hotel.
        await saga.compensate()
        raise

    saga.commit()
    return [str(hotel), str(flight)]
# [end:saga]
