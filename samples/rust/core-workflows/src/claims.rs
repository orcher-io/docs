//! One insurance claim, three kinds of machines: content/guides/operations/queue/index.mdx.
use orcher_sdk::prelude::*;

// [start:claim]
#[workflow]
async fn settle_claim(ctx: WorkflowContext, claim_id: String) -> Result<()> {
    // 1. Machines with a graphics card look at the photos.
    let cents: u64 = ctx
        .execute_child_workflow("estimate_damage", claim_id.clone())
        .task_queue("gpu")
        .await?;

    // 2. Only the machines in the payments network can reach the bank.
    let payment = ClaimPayment {
        claim_id: claim_id.clone(),
        cents,
    };
    let _: () = ctx
        .execute_child_workflow("pay_claim", payment)
        .task_queue("payments")
        .await?;

    // 3. A task runs on the queue of its own workflow, here "claims".
    ctx.execute_task(write_letter, claim_id).await
}

#[workflow]
async fn estimate_damage(ctx: WorkflowContext, claim_id: String) -> Result<u64> {
    ctx.execute_task(read_photos, claim_id).await
}

#[workflow]
async fn pay_claim(ctx: WorkflowContext, payment: ClaimPayment) -> Result<()> {
    ctx.execute_task(send_payment, payment).await
}
// [end:claim]

#[derive(Serialize, Deserialize)]
struct ClaimPayment {
    claim_id: String,
    cents: u64,
}

#[task(retry = 5)]
async fn read_photos(_ctx: TaskContext, claim_id: String) -> Result<u64> {
    // Run your model on the photos here.
    println!("{claim_id}: photos read");
    Ok(120_000)
}

#[task(retry = 10)]
async fn send_payment(_ctx: TaskContext, payment: ClaimPayment) -> Result<()> {
    // Call the bank here, with the claim ID as the idempotency key.
    println!("{}: paid {}", payment.claim_id, payment.cents);
    Ok(())
}

#[task(retry = 10)]
async fn write_letter(_ctx: TaskContext, claim_id: String) -> Result<()> {
    println!("{claim_id}: letter sent");
    Ok(())
}

// [start:worker]
pub async fn run_worker() -> Result<()> {
    // The same program runs everywhere. Its settings say which work it takes.
    let queue = std::env::var("TASK_QUEUE").unwrap_or("claims".to_string());
    let at_once = std::env::var("MAX_TASKS").ok().and_then(|n| n.parse().ok());

    let worker = Worker::builder()
        .server_url("http://localhost:50051")
        .task_queue(queue)
        .max_concurrent_tasks(at_once.unwrap_or(100))
        .build()
        .await?;
    worker.run().await
}
// [end:worker]
