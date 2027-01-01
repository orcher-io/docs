//! An update that can be refused: content/guides/core/state-management/index.mdx.

// [start:workflow]
use std::sync::{Arc, Mutex};
use std::time::Duration;

use orcher_sdk::prelude::*;

#[derive(Clone, Serialize, Deserialize)]
pub struct Shipment {
    pub order_id: String,
    pub address: String,
}

#[task(retry = 10)]
async fn hand_to_courier(_ctx: TaskContext, shipment: Shipment) -> Result<String> {
    // Print the label and hand the parcel over here.
    Ok(format!(
        "{} goes to {}",
        shipment.order_id, shipment.address
    ))
}

#[workflow]
async fn deliver_order(ctx: WorkflowContext, order: Shipment) -> Result<String> {
    // The address, and whether the parcel is packed.
    let state = Arc::new(Mutex::new((order.address, false)));

    let current = state.clone();
    ctx.register_update_handler("change_address", move |address: String| {
        let current = current.clone();
        async move {
            let mut state = current.lock().unwrap();
            // Check first. An error here refuses the update.
            if state.1 {
                return Err(Error::Other("the parcel is already packed".to_string()));
            }
            if address.trim().is_empty() {
                return Err(Error::Other("an address is needed".to_string()));
            }
            // Then change the state.
            state.0 = address.clone();
            Ok(address)
        }
    });

    // The event carries no data, so its type is `()`.
    let two_days = Duration::from_secs(2 * 24 * 60 * 60);
    let packed: Option<()> = ctx.wait_for_event_with_timeout("packed", two_days).await?;
    if packed.is_none() {
        return Ok("not packed in time".to_string());
    }

    let address = {
        let mut state = state.lock().unwrap();
        state.1 = true;
        state.0.clone()
    };
    let shipment = Shipment {
        order_id: order.order_id,
        address,
    };
    ctx.execute_task(hand_to_courier, shipment).await
}
// [end:workflow]

// [start:ask]
/// Your website calls this when the customer changes the address.
pub async fn change_address(client: &Client, workflow_id: &str, address: &str) -> Result<String> {
    let handle = client.get_workflow_handle(workflow_id).await?;
    let changed: Result<String> = handle.update("change_address", address).await;
    match changed {
        Ok(address) => Ok(format!("It now goes to {address}")),
        // The workflow goes on as if nobody had asked.
        Err(error) => Ok(format!("Not changed: {error}")),
    }
}

/// Your warehouse calls this.
pub async fn parcel_packed(client: &Client, workflow_id: &str) -> Result<()> {
    let handle = client.get_workflow_handle(workflow_id).await?;
    handle.send_event("packed", ()).await?;
    Ok(())
}
// [end:ask]
