//! Waiting for events: content/guides/core/events/receiving-events.mdx.

use orcher_sdk::prelude::*;

// [start:wait]
#[derive(Serialize, Deserialize)]
pub struct Decision {
    pub approved: bool,
    pub by: String,
}

#[workflow]
async fn approve_expense(ctx: WorkflowContext, expense_id: String) -> Result<String> {
    let decision: Decision = ctx.wait_for_event("decision").await?;

    if !decision.approved {
        return Ok(format!("{expense_id} rejected by {}", decision.by));
    }
    Ok(format!("{expense_id} approved by {}", decision.by))
}
// [end:wait]

// [start:send]
pub async fn send_decision(client: &Client, workflow_id: &str) -> Result<()> {
    let handle = client.get_workflow_handle(workflow_id).await?;
    let decision = Decision {
        approved: true,
        by: "maria".to_string(),
    };
    handle.send_event("decision", decision).await?;
    Ok(())
}
// [end:send]

// [start:chain]
#[workflow]
async fn approve_large_expense(ctx: WorkflowContext, expense_id: String) -> Result<String> {
    for name in ["manager_decision", "finance_decision"] {
        let decision: Decision = ctx.wait_for_event(name).await?;
        if !decision.approved {
            return Ok(format!("{expense_id} rejected by {}", decision.by));
        }
    }
    Ok(format!("{expense_id} approved"))
}
// [end:chain]

// [start:child]
#[task]
async fn charge_order(_ctx: TaskContext, order_id: String) -> Result<String> {
    Ok(format!("ch_{order_id}"))
}

#[workflow]
async fn prepare_order(ctx: WorkflowContext, order_id: String) -> Result<String> {
    // Reserve the stock here, then hold the parcel until the money is in.
    let charge_id: String = ctx.wait_for_event("paid").await?;
    Ok(format!("{order_id} sent, paid with {charge_id}"))
}

#[workflow]
async fn sell_order(ctx: WorkflowContext, order_id: String) -> Result<String> {
    // Starting the child doesn't wait for it, so both go on side by side.
    let child = ctx
        .start_child_workflow("prepare_order", order_id.clone())
        .await?;

    let charge_id: String = ctx.execute_task(charge_order, order_id).await?;
    child.send_event("paid", charge_id).await?;

    child.result().await
}
// [end:child]
