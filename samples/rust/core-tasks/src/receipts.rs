//! A task whose logic is a plain function, and its tests.

// [start:define]
use orcher_sdk::prelude::*;

#[derive(Clone, Serialize, Deserialize)]
pub struct Payment {
    pub name: String,
    pub cents: u64,
}

/// The logic: an ordinary function that needs nothing from Orcher.
pub fn receipt_text(name: &str, cents: u64) -> String {
    format!(
        "Thanks, {name}. You paid ${}.{:02}.",
        cents / 100,
        cents % 100
    )
}

#[task]
pub async fn send_receipt(_ctx: TaskContext, payment: Payment) -> Result<String> {
    let text = receipt_text(&payment.name, payment.cents);
    // Send the text here, and return the message's ID.
    println!("{text}");
    Ok("msg_1".to_string())
}

#[workflow]
pub async fn finish_order(ctx: WorkflowContext, payment: Payment) -> Result<String> {
    let message_id: String = ctx.execute_task(send_receipt, payment).await?;
    Ok(format!("done, {message_id}"))
}
// [end:define]

#[cfg(test)]
mod tests {
    // [start:logic]
    use super::*;

    #[test]
    fn shows_the_amount_in_dollars() {
        assert_eq!(receipt_text("Maria", 1205), "Thanks, Maria. You paid $12.05.");
    }
    // [end:logic]

    // [start:workflow]
    use orcher_sdk::testing::{MockRegistry, MockTaskBuilder, TestWorkflowExecutor};
    use orcher_sdk::workflow::WorkflowExecution;
    use std::sync::{Arc, RwLock};

    #[tokio::test]
    async fn returns_the_message_id() -> Result<()> {
        let mocks = Arc::new(RwLock::new(MockRegistry::new()));
        MockTaskBuilder::new("send_receipt".to_string(), mocks.clone()).returns("msg_test");

        let run = WorkflowExecution::new(
            "order-1".to_string(), // workflow ID
            "run-1".to_string(),   // run ID
            "finish_order".to_string(),
            "default".to_string(), // namespace
            "orders".to_string(),  // task queue
        );
        let payment = Payment {
            name: "Maria".to_string(),
            cents: 1205,
        };
        let result: String = TestWorkflowExecutor::new(mocks)
            .execute_workflow(finish_order, run, payment)
            .await?;

        assert_eq!(result, "done, msg_test");
        Ok(())
    }
    // [end:workflow]
}
