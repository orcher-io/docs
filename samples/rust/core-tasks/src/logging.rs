//! A task whose log lines can be found by workflow ID.

use orcher_sdk::prelude::*;

/// Stands in for the client of the payment service.
mod payments {
    use orcher_sdk::prelude::Result;

    pub async fn refund(cents: u64, key: &str, request_id: &str) -> Result<String> {
        println!("X-Request-Id: {request_id}, refund {cents} with key {key}");
        Ok(format!("re_{key}"))
    }
}

// [start:log]
#[derive(Serialize, Deserialize)]
pub struct ReturnedItem {
    pub order_id: String,
    pub cents: u64,
}

#[task(retry = 5)]
pub async fn refund_customer(ctx: TaskContext, item: ReturnedItem) -> Result<String> {
    // Every line inside this span carries these fields.
    let span = tracing::info_span!(
        "refund_customer",
        workflow_id = ctx.workflow_id(),
        run_id = ctx.run_id(),
        attempt = ctx.attempt(),
    );
    span.in_scope(|| tracing::info!(cents = item.cents, "asking for the refund"));

    // The payment service gets the workflow ID too, and logs it.
    let key = format!("refund-{}", item.order_id);
    let refund_id = payments::refund(item.cents, &key, ctx.workflow_id()).await?;

    span.in_scope(|| tracing::info!(refund_id, "refund accepted"));
    Ok(refund_id)
}
// [end:log]
