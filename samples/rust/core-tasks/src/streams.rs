//! Streams and model usage.

// [start:write]
use orcher_sdk::prelude::*;

#[task]
pub async fn write_answer(ctx: TaskContext, prompt: String) -> Result<String> {
    let mut answer = String::new();
    for token in generate(&prompt) {
        ctx.stream("tokens").write(&token).await?;
        answer.push_str(&token);
    }

    // Take these numbers from the provider's reply.
    ctx.record_usage(120, 40)
        .finish_reason("stop")?
        .cost(0.0041, "USD")?;
    Ok(answer)
}
// [end:write]

/// Stands for a call to a model.
fn generate(prompt: &str) -> Vec<String> {
    vec!["You".into(), " asked: ".into(), prompt.into()]
}

// [start:read]
pub async fn show_answer(handle: &WorkflowHandle) -> Result<()> {
    let mut attempt = 1;
    let mut tokens = handle.stream("tokens");
    while let Some(chunk) = tokens.next().await? {
        if chunk.attempt != attempt {
            attempt = chunk.attempt;
            println!("\n(starting again)");
        }
        print!("{}", chunk.value::<String>()?);
    }
    Ok(())
}
// [end:read]

// [start:resume]
pub async fn read_on(handle: &WorkflowHandle, offset: u64) -> Result<u64> {
    let mut tokens = handle.stream("tokens").from_offset(offset);
    if let Some(chunk) = tokens.next().await? {
        print!("{}", chunk.value::<String>()?);
    }
    Ok(tokens.next_offset())
}
// [end:resume]
