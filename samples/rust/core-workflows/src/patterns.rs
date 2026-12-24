//! The basic shapes of a workflow: in order, at once, a choice, a loop and a failure.

use orcher_sdk::prelude::*;

#[task(retry = 3)]
async fn take_payment(_ctx: TaskContext, order_id: String) -> Result<String> {
    println!("take_payment {order_id}");
    Ok(format!("pay_{order_id}"))
}

#[task(retry = 3)]
async fn ship_order(_ctx: TaskContext, payment_id: String) -> Result<String> {
    println!("ship_order {payment_id}");
    Ok(format!("track_{payment_id}"))
}

#[task(retry = 3)]
async fn check_stock(_ctx: TaskContext, order_id: String) -> Result<bool> {
    println!("check_stock {order_id}");
    Ok(!order_id.starts_with("none"))
}

#[task(retry = 3)]
async fn check_address(_ctx: TaskContext, order_id: String) -> Result<bool> {
    println!("check_address {order_id}");
    Ok(true)
}

#[task(retry = 3)]
async fn tell_customer(_ctx: TaskContext, message: String) -> Result<bool> {
    println!("tell_customer {message}");
    Ok(true)
}

// [start:sequence]
#[workflow]
async fn pay_then_ship(ctx: WorkflowContext, order_id: String) -> Result<String> {
    let payment_id: String = ctx.execute_task(take_payment, order_id).await?;
    let tracking: String = ctx.execute_task(ship_order, payment_id).await?;
    Ok(tracking)
}
// [end:sequence]

// [start:parallel]
#[workflow]
async fn check_order(ctx: WorkflowContext, order_id: String) -> Result<bool> {
    // Both tasks start now. This waits until both are done.
    let (in_stock, address_ok): (bool, bool) = tokio::try_join!(
        ctx.execute_task(check_stock, order_id.clone()),
        ctx.execute_task(check_address, order_id),
    )?;
    Ok(in_stock && address_ok)
}
// [end:parallel]

// [start:branch]
#[workflow]
async fn ship_if_in_stock(ctx: WorkflowContext, order_id: String) -> Result<String> {
    let in_stock: bool = ctx.execute_task(check_stock, order_id.clone()).await?;
    if in_stock {
        ctx.execute_task(ship_order, order_id).await
    } else {
        let _: bool = ctx
            .execute_task(tell_customer, format!("{order_id} is delayed"))
            .await?;
        Ok("delayed".to_string())
    }
}
// [end:branch]

// [start:loop]
#[workflow]
async fn ship_all(ctx: WorkflowContext, order_ids: Vec<String>) -> Result<Vec<String>> {
    let mut shipped = Vec::new();
    for order_id in order_ids {
        // The next order waits until this one is done.
        let tracking: String = ctx.execute_task(ship_order, order_id).await?;
        shipped.push(tracking);
    }
    Ok(shipped)
}
// [end:loop]

// [start:failure]
use orcher_sdk::error::WorkflowError;

#[task(retry = 3)]
async fn charge_saved_card(_ctx: TaskContext, order_id: String) -> Result<String> {
    // Call your payment provider here.
    Err(Error::Other(format!("no card for {order_id}")))
}

#[workflow]
async fn charge_or_ask(ctx: WorkflowContext, order_id: String) -> Result<String> {
    match ctx.execute_task(charge_saved_card, order_id.clone()).await {
        Ok(payment_id) => Ok(payment_id),
        // All three attempts failed.
        Err(Error::Workflow(WorkflowError::TaskFailed { .. })) => {
            let _: bool = ctx
                .execute_task(tell_customer, format!("please pay for {order_id}"))
                .await?;
            Ok("asked for another card".to_string())
        }
        Err(other) => Err(other),
    }
}
// [end:failure]

// [start:wait]
use std::time::Duration;

#[workflow]
async fn refund_if_approved(ctx: WorkflowContext, order_id: String) -> Result<String> {
    let approved: Option<bool> = ctx
        .wait_for_event_with_timeout("refund_approved", Duration::from_secs(3 * 24 * 60 * 60))
        .await?;

    match approved {
        Some(true) => Ok("refunded".to_string()),
        Some(false) => Ok("declined".to_string()),
        // Nobody answered in three days.
        None => {
            let _: bool = ctx
                .execute_task(
                    tell_customer,
                    format!("your refund for {order_id} is delayed"),
                )
                .await?;
            Ok("no answer".to_string())
        }
    }
}
// [end:wait]
