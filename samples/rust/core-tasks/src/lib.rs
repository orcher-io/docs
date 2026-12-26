//! The first task a reader writes, and the workflow that runs it.

pub mod configure;
pub mod idempotent;
pub mod limits;
pub mod logging;
pub mod receipts;
pub mod streams;

// [start:define]
use orcher_sdk::error::TaskError;
use orcher_sdk::prelude::*;

#[derive(Serialize, Deserialize)]
pub struct User {
    pub user_id: String,
    pub email: String,
}

#[task(retry = 5, timeout = 30)]
pub async fn send_welcome(ctx: TaskContext, user: User) -> Result<String> {
    if !user.email.contains('@') {
        // Trying again can't fix this, so the task fails at once.
        return Err(TaskError::non_retryable("InvalidEmail", "not an email address").into());
    }

    // The same on every attempt, so the provider can ignore a repeat.
    let key = format!("{}:{}", ctx.workflow_id(), ctx.task_id());

    // Call your email provider here, and pass it the key.
    println!("welcome sent to {} ({key})", user.email);
    Ok(format!("msg_{}", user.user_id))
}
// [end:define]

// [start:call]
#[workflow]
async fn sign_up(ctx: WorkflowContext, user: User) -> Result<String> {
    let message_id: String = ctx.execute_task(send_welcome, user).await?;
    Ok(message_id)
}
// [end:call]
