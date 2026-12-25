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
        by: "ada".to_string(),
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
