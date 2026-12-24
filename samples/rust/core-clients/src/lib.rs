//! Code outside a workflow that drives one: starting it, sending it events,
//! querying it, and serving actors.

// [start:approve]
use orcher_sdk::client::StartWorkflowOptions;
use orcher_sdk::prelude::*;

pub async fn approve_order() -> Result<()> {
    let client = Client::connect("http://localhost:50051").await?;

    // Start the approval workflow
    let handle = client
        .start_workflow_with_options(
            "order_approval",
            "order_123".to_string(),
            StartWorkflowOptions::new("orders").with_workflow_id("approval-order_123"),
        )
        .await?;
    println!("Workflow started: {}", handle.id());

    // Later: send the approval event (e.g. from a REST API handler)
    handle
        .send_event(
            "approve",
            serde_json::json!({
                "approved": true,
                "approver": "manager@company.com",
                "reason": "Approved by manager",
            }),
        )
        .await?;

    // Wait for the workflow to complete
    let result: serde_json::Value = handle.result().await?;
    println!("Workflow completed: {result}");
    Ok(())
}
// [end:approve]

// [start:query]
pub async fn check_order_status(client: &Client, workflow_id: &str) -> Result<()> {
    let handle = client.get_workflow_handle(workflow_id).await?;

    // Query registered handlers by name
    let status: String = handle.query("get_status", ()).await?;
    let progress: serde_json::Value = handle.query("get_progress", ()).await?;

    println!("Workflow status: {status}");
    println!("Progress: {progress}");
    Ok(())
}
// [end:query]

// [start:start-parent]
#[derive(Serialize, Deserialize)]
pub struct OrderData {
    pub id: String,
    pub customer_id: String,
    pub items: Vec<String>,
    pub total: f64,
}

pub async fn start_parent(client: &Client) -> Result<()> {
    let order = OrderData {
        id: "ord-123".to_string(),
        customer_id: "cust-456".to_string(),
        items: vec!["item-1".to_string(), "item-2".to_string()],
        total: 99.99,
    };

    let handle = client
        .start_workflow_with_options(
            "process_order",
            order,
            StartWorkflowOptions::new("orders").with_workflow_id("ord-123"),
        )
        .await?;
    println!("Order processing started: {}", handle.id());

    let result: serde_json::Value = handle.result().await?;
    println!("Order result: {result}");
    Ok(())
}
// [end:start-parent]

// [start:tree]
/// Prints the state of a parent and of the children it started. The caller
/// knows the children's ids because it chose them when it started them.
pub async fn print_tree(client: &Client, parent_id: &str, child_ids: &[String]) -> Result<()> {
    let parent = client.get_workflow_handle(parent_id).await?;
    println!("{parent_id}: {:?}", parent.status().await?);

    for child_id in child_ids {
        let child = client.get_workflow_handle(child_id.as_str()).await?;
        println!("  {child_id}: {:?}", child.status().await?);
    }
    Ok(())
}
// [end:tree]

// [start:actor-worker]
#[actor(name = "ShoppingCart")]
pub struct ShoppingCart;

#[operations]
impl ShoppingCart {
    #[operation(exclusive)]
    pub async fn clear(ctx: ActorContext) -> Result<bool> {
        ctx.state().delete("cart").await
    }
}

pub async fn run_worker() -> Result<()> {
    // Every #[actor] linked into the binary is registered.
    let worker = Worker::builder()
        .server_url("http://localhost:50051")
        .task_queue("carts")
        .build()
        .await?;
    worker.run().await
}
// [end:actor-worker]
