//! Rate limits that tasks share.

// [start:call]
use orcher_sdk::prelude::*;

#[workflow]
async fn answer(ctx: WorkflowContext, question: String) -> Result<String> {
    // About 4 characters are one token, and the reply takes up to 500.
    let expected = question.len() as u64 / 4 + 500;
    ctx.execute_task(ask_model, question)
        .rate_limit("openai", expected)
        .await
}
// [end:call]

struct Reply {
    status: u16,
    retry_after: u64,
    text: String,
    total_tokens: u64,
}

async fn call_provider(prompt: &str) -> Result<Reply> {
    Ok(Reply {
        status: 200,
        retry_after: 0,
        text: format!("You asked: {prompt}"),
        total_tokens: 120,
    })
}

// [start:task]
use orcher_sdk::error::TaskError;
use std::time::Duration;

#[task]
pub async fn ask_model(ctx: TaskContext, prompt: String) -> Result<String> {
    let reply = call_provider(&prompt).await?;
    if reply.status == 429 {
        let wait = Duration::from_secs(reply.retry_after);
        return Err(TaskError::rate_limited(wait, "the provider is busy").into());
    }

    ctx.record_rate_limit_use(reply.total_tokens);
    Ok(reply.text)
}
// [end:task]
