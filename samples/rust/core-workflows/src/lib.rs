//! The first workflow a reader writes, and the client that starts it.

pub mod address_change;
pub mod claims;
pub mod customer_file;
pub mod error_codes;
pub mod errors;
pub mod event_patterns;
pub mod events;
pub mod fan_out;
pub mod flights;
pub mod hiring;
pub mod meals;
pub mod nightly_sales;
pub mod office;
pub mod patterns;
pub mod progress;
pub mod renewal;
pub mod saga;
pub mod shipment;
pub mod spare_parts;
pub mod status;
pub mod videos;

// [start:define]
use orcher_sdk::prelude::*;

#[derive(Clone, Serialize, Deserialize)]
pub struct Order {
    pub order_id: String,
    pub email: String,
}

#[task(retry = 3)]
async fn charge_card(_ctx: TaskContext, order: Order) -> Result<String> {
    // Call your payment provider here.
    Ok(format!("ch_{}", order.order_id))
}

#[task(retry = 3)]
async fn send_receipt(_ctx: TaskContext, order: Order) -> Result<()> {
    // Send the email here.
    println!("receipt sent to {}", order.email);
    Ok(())
}

#[workflow(name = "process_order")]
async fn process_order(ctx: WorkflowContext, order: Order) -> Result<String> {
    let charge_id: String = ctx.execute_task(charge_card, order.clone()).await?;

    // If the worker crashes here, the card isn't charged again.
    let _: () = ctx.execute_task(send_receipt, order).await?;
    Ok(charge_id)
}
// [end:define]

// [start:start]
use orcher_sdk::client::StartWorkflowOptions;

pub async fn start_order() -> Result<()> {
    let client = Client::connect("http://localhost:50051").await?;
    let order = Order {
        order_id: "42".to_string(),
        email: "maria@example.com".to_string(),
    };

    let handle = client
        .start_workflow_with_options(
            "process_order",
            order,
            StartWorkflowOptions::new("orders").with_workflow_id("order-42"),
        )
        .await?;

    let charge_id: String = handle.result().await?;
    println!("charged: {charge_id}");
    Ok(())
}
// [end:start]
