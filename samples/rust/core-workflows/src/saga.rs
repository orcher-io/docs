//! Undoing finished steps: content/guides/patterns/saga/index.mdx.
use orcher_sdk::prelude::*;
use orcher_sdk::workflow::Saga;

#[derive(Serialize, Deserialize)]
struct MarketOrder {
    id: String,
    sellers: Vec<String>,
}

/// What one seller sends for an order.
#[derive(Clone, Serialize, Deserialize)]
struct Parcel {
    order_id: String,
    seller: String,
}

#[task(retry = 5)]
async fn hold_payment(_ctx: TaskContext, order_id: String) -> Result<()> {
    // Ask the bank to set the money aside, with the order ID as the reference.
    println!("{order_id}: payment held");
    Ok(())
}

#[task(retry = 5)]
async fn capture_payment(_ctx: TaskContext, order_id: String) -> Result<()> {
    // Take the money that is on hold.
    println!("{order_id}: payment taken");
    Ok(())
}

#[task(retry = 20)]
async fn cancel_payment(_ctx: TaskContext, order_id: String) -> Result<()> {
    // Look up the payment by order ID. Release the hold, or refund the money
    // if it was taken. If there is no payment, that's fine.
    println!("{order_id}: payment cancelled");
    Ok(())
}

// [start:stock]
#[task(retry = 5)]
async fn reserve_stock(_ctx: TaskContext, parcel: Parcel) -> Result<()> {
    // Ask the seller to reserve the items, and send the order ID along.
    if parcel.seller == "sold-out" {
        return Err(Error::Other("sold out".to_string()));
    }
    println!("{}: stock reserved at {}", parcel.order_id, parcel.seller);
    Ok(())
}

#[task(retry = 20)]
async fn release_stock(_ctx: TaskContext, parcel: Parcel) -> Result<()> {
    // Release by order ID. If nothing is reserved, that's fine.
    println!("{}: stock released at {}", parcel.order_id, parcel.seller);
    Ok(())
}
// [end:stock]

#[task(retry = 5)]
async fn book_courier(_ctx: TaskContext, parcel: Parcel) -> Result<()> {
    println!("{}: courier booked for {}", parcel.order_id, parcel.seller);
    Ok(())
}

#[task(retry = 20)]
async fn cancel_courier(_ctx: TaskContext, parcel: Parcel) -> Result<()> {
    println!(
        "{}: courier cancelled for {}",
        parcel.order_id, parcel.seller
    );
    Ok(())
}

// [start:saga]
#[workflow]
async fn marketplace_order(ctx: WorkflowContext, order: MarketOrder) -> Result<String> {
    let mut saga = Saga::new();

    // 1. Set the money aside. First say how to undo the step, then do it.
    saga.add_compensation(cancel_payment, order.id.clone())?;
    let _: () = saga
        .add_step(&ctx, hold_payment, order.id.clone())
        .execute()
        .await?;

    // 2. Every seller reserves the items, and gets a courier.
    for seller in order.sellers {
        let parcel = Parcel {
            order_id: order.id.clone(),
            seller,
        };
        saga.add_compensation(release_stock, parcel.clone())?;
        let _: () = saga
            .add_step(&ctx, reserve_stock, parcel.clone())
            .execute()
            .await?;

        saga.add_compensation(cancel_courier, parcel.clone())?;
        let _: () = saga.add_step(&ctx, book_courier, parcel).execute().await?;
    }

    // 3. Everything is in place. Take the money.
    let _: () = saga
        .add_step(&ctx, capture_payment, order.id)
        .execute()
        .await?;

    // If any step fails for good, the ones before it are undone by now.
    saga.commit();
    Ok("ordered".to_string())
}
// [end:saga]
