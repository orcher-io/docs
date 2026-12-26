//! A workflow that runs for two weeks: content/guides/patterns/long-running/index.mdx.

// [start:trial]
use orcher_sdk::prelude::*;
use std::time::Duration;

const DAY: Duration = Duration::from_secs(24 * 60 * 60);

#[derive(Serialize, Deserialize)]
struct Email {
    to: String,
    text: String,
}

#[task(retry = 5)]
async fn send_email(_ctx: TaskContext, email: Email) -> Result<()> {
    // Send the email here.
    println!("to {}: {}", email.to, email.text);
    Ok(())
}

#[task(retry = 20)]
async fn close_trial(_ctx: TaskContext, address: String) -> Result<()> {
    // Move the account to the free plan here.
    println!("trial of {address} closed");
    Ok(())
}

#[workflow]
async fn free_trial(ctx: WorkflowContext, address: String) -> Result<String> {
    for (text, days) in [
        ("Welcome! Your trial lasts 14 days.", 7),
        ("You have a week left.", 6),
        ("Your trial ends tomorrow.", 1),
    ] {
        let email = Email {
            to: address.clone(),
            text: text.to_string(),
        };
        let _: () = ctx.execute_task(send_email, email).await?;

        // Wait until the customer picks a plan, or the days have passed.
        let plan: Option<String> = ctx
            .wait_for_event_with_timeout("upgraded", DAY * days)
            .await?;
        if let Some(plan) = plan {
            return Ok(plan);
        }
    }

    let _: () = ctx.execute_task(close_trial, address).await?;
    Ok("free".to_string())
}
// [end:trial]
