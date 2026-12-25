//! Uses of events: content/guides/core/events/patterns.mdx.

use std::time::Duration;

use orcher_sdk::prelude::*;

// [start:callback]
#[task]
async fn open_payment(_ctx: TaskContext, reference: String) -> Result<String> {
    // Open the payment at your provider, with this reference.
    Ok(format!("pay_{reference}"))
}

#[task]
async fn look_up_payment(_ctx: TaskContext, payment_id: String) -> Result<bool> {
    // Ask the provider if this payment was paid.
    println!("no webhook for {payment_id}");
    Ok(false)
}

#[workflow]
async fn collect_payment(ctx: WorkflowContext, _order_id: String) -> Result<String> {
    // The provider puts the reference in its webhook, so your handler knows
    // which workflow to send the event to.
    let reference = ctx.workflow_id().to_string();
    let payment_id: String = ctx.execute_task(open_payment, reference).await?;

    let answer: Option<bool> = ctx
        .wait_for_event_with_timeout("payment_settled", Duration::from_secs(15 * 60))
        .await?;
    let paid = match answer {
        Some(paid) => paid,
        // No webhook came. That doesn't mean that nobody paid, so ask.
        None => ctx.execute_task(look_up_payment, payment_id).await?,
    };
    Ok(if paid { "paid" } else { "not paid" }.to_string())
}
// [end:callback]

// [start:control]
#[task]
async fn import_batch(_ctx: TaskContext, batch: u32) -> Result<()> {
    println!("importing batch {batch}");
    Ok(())
}

#[workflow]
async fn import_all(ctx: WorkflowContext, batches: u32) -> Result<String> {
    for batch in 0..batches {
        let control: Option<String> = ctx
            .wait_for_event_with_timeout("control", Duration::from_millis(100))
            .await?;
        if control.as_deref() == Some("pause") {
            while ctx.wait_for_event::<String>("control").await? != "resume" {}
        }

        let _: () = ctx.execute_task(import_batch, batch).await?;
    }
    Ok(format!("{batches} batches imported"))
}
// [end:control]
