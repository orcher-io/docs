//! A storm closes an airport: content/guides/patterns/parent-child/index.mdx.
use orcher_sdk::error::WorkflowError;
use orcher_sdk::prelude::*;
use std::time::Duration;

#[task(retry = 10)]
async fn list_bookings(_ctx: TaskContext, flight: String) -> Result<Vec<String>> {
    // Read them from your booking system.
    let names = ["maria", "daniel", "sofia", "no-phone"];
    Ok(names.map(|name| format!("{flight}-{name}")).to_vec())
}

#[task(retry = 10)]
async fn find_plane(_ctx: TaskContext, flight: String) -> Result<String> {
    // Ask the planning system for a plane with enough seats.
    Ok(format!("{flight}B tomorrow at 08:00"))
}

#[derive(Serialize, Deserialize)]
struct Text {
    booking: String,
    text: String,
}

#[task(retry = 3)]
async fn send_text(_ctx: TaskContext, message: Text) -> Result<()> {
    if message.booking.ends_with("no-phone") {
        return Err(Error::Other("this booking has no phone number".to_string()));
    }
    println!("{}: {}", message.booking, message.text);
    Ok(())
}

#[derive(Serialize, Deserialize)]
struct Seat {
    booking: String,
    flight: String,
}

#[task(retry = 10)]
async fn book_seat(_ctx: TaskContext, seat: Seat) -> Result<()> {
    println!("{}: has a seat on {}", seat.booking, seat.flight);
    Ok(())
}

#[task(retry = 10)]
async fn pay_back(_ctx: TaskContext, booking: String) -> Result<()> {
    // Send the booking along, so that the bank pays only once.
    println!("{booking}: has the money back");
    Ok(())
}

// [start:passenger]
#[workflow]
async fn help_passenger(ctx: WorkflowContext, booking: String) -> Result<String> {
    let message = Text {
        booking: booking.clone(),
        text: "Your flight is cancelled. We are looking for another one.".to_string(),
    };
    let _: () = ctx.execute_task(send_text, message).await?;

    // The parent sends this event as soon as it has found another plane.
    let flight: String = ctx.wait_for_event("new_flight").await?;
    let message = Text {
        booking: booking.clone(),
        text: format!("You can take {flight}. Is that fine, or do you want your money back?"),
    };
    let _: () = ctx.execute_task(send_text, message).await?;

    // The answer comes from the airline's app. No answer means yes.
    let three_hours = Duration::from_secs(3 * 60 * 60);
    let answer: Option<String> = ctx
        .wait_for_event_with_timeout("answer", three_hours)
        .await?;

    if answer.as_deref() == Some("refund") {
        let _: () = ctx.execute_task(pay_back, booking).await?;
        return Ok("refunded".to_string());
    }
    let _: () = ctx
        .execute_task(book_seat, Seat { booking, flight })
        .await?;
    Ok("flying".to_string())
}
// [end:passenger]

// [start:flight]
#[derive(Default, Serialize, Deserialize)]
struct Report {
    flying: u32,
    refunded: u32,
    /// Bookings and flights that a person has to look at.
    help: Vec<String>,
}

#[workflow]
async fn cancel_flight(ctx: WorkflowContext, flight: String) -> Result<Report> {
    // 1. Start a child for each booking. This doesn't wait for them to finish.
    let bookings: Vec<String> = ctx.execute_task(list_bookings, flight.clone()).await?;
    let mut children = Vec::new();
    for booking in bookings {
        let child = ctx
            .start_child_workflow("help_passenger", booking.clone())
            .workflow_id(booking.clone())
            .await?;
        children.push((booking, child));
    }

    // 2. Find another plane, and tell all the children about it.
    let new_flight: String = ctx.execute_task(find_plane, flight).await?;
    for (_, child) in &children {
        child.send_event("new_flight", new_flight.clone()).await?;
    }

    // 3. Wait for each child. One that failed doesn't stop the others.
    let mut report = Report::default();
    for (booking, child) in children {
        match child.result::<String>().await {
            Ok(result) if result == "flying" => report.flying += 1,
            Ok(_) => report.refunded += 1,
            Err(Error::Workflow(WorkflowError::ChildWorkflowFailed { .. })) => {
                report.help.push(booking)
            }
            Err(other) => return Err(other),
        }
    }
    Ok(report)
}
// [end:flight]

// [start:airport]
#[workflow]
async fn close_airport(ctx: WorkflowContext, flights: Vec<String>) -> Result<Report> {
    // Start a child for each flight. Each of them starts its own children.
    let mut children = Vec::new();
    for flight in flights {
        let child = ctx
            .start_child_workflow("cancel_flight", flight.clone())
            .workflow_id(format!("cancel-{flight}"))
            .await?;
        children.push((flight, child));
    }

    // Add up the reports of all the flights.
    let mut total = Report::default();
    for (flight, child) in children {
        match child.result::<Report>().await {
            Ok(report) => {
                total.flying += report.flying;
                total.refunded += report.refunded;
                total.help.extend(report.help);
            }
            Err(Error::Workflow(WorkflowError::ChildWorkflowFailed { .. })) => {
                total.help.push(flight)
            }
            Err(other) => return Err(other),
        }
    }
    Ok(total)
}
// [end:airport]
