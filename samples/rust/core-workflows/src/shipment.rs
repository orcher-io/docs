//! Following a shipment by its updates: content/guides/use-cases/event-driven/index.mdx.
use orcher_sdk::prelude::*;
use std::collections::HashSet;
use std::time::Duration;

#[task(retry = 10)]
async fn ask_carrier(_ctx: TaskContext, shipment_id: String) -> Result<()> {
    // Open a case with the carrier: where is this box?
    println!("{shipment_id}: asked the carrier");
    Ok(())
}

#[task(retry = 10)]
async fn send_customs_papers(_ctx: TaskContext, shipment_id: String) -> Result<()> {
    // Send the permits for this shipment to the customs office.
    println!("{shipment_id}: sent the papers to customs");
    Ok(())
}

#[task(retry = 10)]
async fn send_new_box(_ctx: TaskContext, shipment_id: String) -> Result<()> {
    // Order a new box. Send the shipment ID along, so that a second try
    // doesn't order two.
    println!("{shipment_id}: ordered a new box");
    Ok(())
}

#[task(retry = 10)]
async fn release_vaccines(_ctx: TaskContext, shipment_id: String) -> Result<()> {
    // Tell the hospital that these vaccines are safe to use.
    println!("{shipment_id}: safe to use");
    Ok(())
}

// [start:track]
#[derive(Serialize, Deserialize)]
pub struct Update {
    pub id: String,
    pub kind: String,
}

#[workflow]
async fn track_shipment(ctx: WorkflowContext, shipment_id: String) -> Result<String> {
    let half_a_day = Duration::from_secs(12 * 60 * 60);
    let mut seen = HashSet::new();
    let mut silent = 0;

    while silent < 3 {
        let update: Option<Update> = ctx
            .wait_for_event_with_timeout("update", half_a_day)
            .await?;

        // Nothing for half a day: ask where the box is, and go on waiting.
        let Some(update) = update else {
            silent += 1;
            let _: () = ctx.execute_task(ask_carrier, shipment_id.clone()).await?;
            continue;
        };
        silent = 0;

        // The same update can come twice. Skip the second one.
        if !seen.insert(update.id) {
            continue;
        }

        match update.kind.as_str() {
            "held_at_customs" => {
                let _: () = ctx
                    .execute_task(send_customs_papers, shipment_id.clone())
                    .await?;
            }
            "too_warm" => {
                let _: () = ctx.execute_task(send_new_box, shipment_id).await?;
                return Ok("spoiled".to_string());
            }
            "delivered" => {
                let _: () = ctx.execute_task(release_vaccines, shipment_id).await?;
                return Ok("delivered".to_string());
            }
            _ => {} // Other updates only show that the box is on its way.
        }
    }

    let _: () = ctx.execute_task(send_new_box, shipment_id).await?;
    Ok("lost".to_string())
}
// [end:track]

// [start:receive]
/// Your web server calls this for every message from the carrier or the box.
pub async fn receive_update(client: &Client, shipment_id: &str, update: Update) -> Result<()> {
    let handle = client.get_workflow_handle(shipment_id).await?;
    handle.send_event("update", update).await?;
    Ok(())
}
// [end:receive]

#[task(retry = 10)]
async fn hold_transfer(_ctx: TaskContext, transfer_id: String) -> Result<()> {
    // Tell the payment system to keep this money back.
    println!("{transfer_id}: held");
    Ok(())
}

#[task(retry = 10)]
async fn warn_customer(_ctx: TaskContext, account: String) -> Result<()> {
    // Call the number that was on file before the password changed.
    println!("{account}: warned the customer");
    Ok(())
}

// [start:watch]
#[derive(Serialize, Deserialize)]
pub struct Transfer {
    pub id: String,
    pub amount: u64,
}

/// Your website starts this when the password of an account changes.
#[workflow]
async fn watch_account(ctx: WorkflowContext, account: String) -> Result<String> {
    let hour = Duration::from_secs(60 * 60);
    loop {
        let transfer: Option<Transfer> =
            ctx.wait_for_event_with_timeout("transfer", hour).await?;

        // An hour without a transfer: nothing to worry about.
        let Some(transfer) = transfer else {
            return Ok("fine".to_string());
        };

        if transfer.amount > 5000 {
            let _: () = ctx.execute_task(hold_transfer, transfer.id).await?;
            let _: () = ctx.execute_task(warn_customer, account).await?;
            return Ok("held".to_string());
        }
    }
}
// [end:watch]
