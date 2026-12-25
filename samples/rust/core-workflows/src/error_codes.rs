//! Telling errors apart by code: content/guides/core/error-handling/error-codes.mdx.

use crate::Order;

// [start:start]
use orcher_sdk::client::StartWorkflowOptions;
use orcher_sdk::prelude::*;

pub async fn place_order(client: &Client, order: Order) -> Result<&'static str> {
    let options =
        StartWorkflowOptions::new("orders").with_workflow_id(format!("order-{}", order.order_id));

    match client
        .start_workflow_with_options("process_order", order, options)
        .await
    {
        Ok(_) => Ok("order placed"),
        Err(e) if e.code() == ErrorCode::WorkflowAlreadyExists => Ok("order already placed"),
        Err(e) => Err(e),
    }
}
// [end:start]
