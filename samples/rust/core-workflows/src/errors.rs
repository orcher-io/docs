// Handling a task that fails: content/guides/core/error-handling/index.mdx.

// [start:handle]
use orcher_sdk::error::{TaskError, WorkflowError};
use orcher_sdk::prelude::*;

#[task(retry = 5)]
async fn charge_customer(_ctx: TaskContext, card: String) -> Result<String> {
    // Call your payment provider here. A network error is tried again.
    if card == "expired" {
        return Err(TaskError::non_retryable("CardDeclined", "the card has expired").into());
    }
    Ok(format!("paid with {card}"))
}

#[workflow]
async fn pay_order(ctx: WorkflowContext, card: String) -> Result<String> {
    match ctx.execute_task(charge_customer, card).await {
        Err(Error::Workflow(WorkflowError::TaskFailed { error_type, .. }))
            if error_type == "CardDeclined" =>
        {
            Ok("ask for another card".to_string())
        }
        other => other,
    }
}
// [end:handle]
