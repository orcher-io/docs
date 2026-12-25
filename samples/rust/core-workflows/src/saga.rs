//! Undoing finished steps: content/guides/patterns/saga/index.mdx.

// [start:saga]
use orcher_sdk::prelude::*;
use orcher_sdk::workflow::Saga;

#[task(retry = 3)]
async fn book_hotel(_ctx: TaskContext, trip_id: String) -> Result<String> {
    // Book the hotel here, and give the hotel your trip ID.
    Ok(format!("hotel for {trip_id}"))
}

#[task(retry = 20)]
async fn cancel_hotel(_ctx: TaskContext, trip_id: String) -> Result<()> {
    // Cancel by trip ID. If there is no such booking, that's fine.
    println!("hotel cancelled for {trip_id}");
    Ok(())
}

#[task(retry = 3)]
async fn book_flight(_ctx: TaskContext, trip_id: String) -> Result<String> {
    // Book the flight here.
    if trip_id == "full" {
        return Err(Error::Other("no seats left".to_string()));
    }
    Ok(format!("flight for {trip_id}"))
}

#[task(retry = 20)]
async fn cancel_flight(_ctx: TaskContext, trip_id: String) -> Result<()> {
    println!("flight cancelled for {trip_id}");
    Ok(())
}

#[workflow]
async fn book_trip(ctx: WorkflowContext, trip_id: String) -> Result<Vec<String>> {
    let mut saga = Saga::new();

    // First say how to undo the step, then do it.
    saga.add_compensation(cancel_hotel, trip_id.clone())?;
    let hotel = saga
        .add_step(&ctx, book_hotel, trip_id.clone())
        .execute()
        .await?;

    // If this fails for good, the flight and then the hotel are cancelled.
    saga.add_compensation(cancel_flight, trip_id.clone())?;
    let flight = saga.add_step(&ctx, book_flight, trip_id).execute().await?;

    saga.commit();
    Ok(vec![hotel, flight])
}
// [end:saga]
