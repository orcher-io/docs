//! A payment that takes a month: content/guides/use-cases/financial-workflows/index.mdx.
use orcher_sdk::prelude::*;
use std::time::Duration;

#[derive(Serialize, Deserialize)]
struct Notice {
    plan_id: String,
    text: String,
}

#[task(retry = 10)]
async fn check_risk(_ctx: TaskContext, plan_id: String) -> Result<u32> {
    // Ask your risk service. Return a score from 0 to 100.
    Ok(if plan_id.starts_with("risky") { 90 } else { 10 })
}

#[task(retry = 10)]
async fn ask_risk_team(_ctx: TaskContext, plan_id: String) -> Result<()> {
    // Open a case for the risk team, with a link to the plan.
    println!("{plan_id}: please review");
    Ok(())
}

#[task(retry = 10)]
async fn email_customer(_ctx: TaskContext, notice: Notice) -> Result<()> {
    // Send an email to the customer who owns the plan.
    println!("{}: {}", notice.plan_id, notice.text);
    Ok(())
}

// [start:charge]
#[task(retry = 10)]
async fn charge_plan(_ctx: TaskContext, payment_id: String) -> Result<bool> {
    // Send the payment ID to the payment service as the idempotency key.
    // Return true if the card was charged, and false if it was declined.
    // If the service doesn't answer, return an error. The task then runs again.
    let declined = payment_id.starts_with("no-money");
    println!(
        "{payment_id}: {}",
        if declined { "declined" } else { "charged" }
    );
    Ok(!declined)
}
// [end:charge]

#[task(retry = 10)]
async fn suspend_plan(_ctx: TaskContext, plan_id: String) -> Result<()> {
    println!("{plan_id}: suspended");
    Ok(())
}

#[task(retry = 10)]
async fn refund_plan(_ctx: TaskContext, payment_id: String) -> Result<()> {
    // Refund by payment ID, so that a second try doesn't refund twice.
    println!("{payment_id}: refunded");
    Ok(())
}

// [start:renewal]
const DAY: Duration = Duration::from_secs(24 * 60 * 60);

#[workflow]
async fn renew_plan(ctx: WorkflowContext, plan_id: String) -> Result<String> {
    let tell = |text: &str| Notice {
        plan_id: plan_id.clone(),
        text: text.to_string(),
    };

    // 1. A person looks at risky payments. No answer means no.
    let score: u32 = ctx.execute_task(check_risk, plan_id.clone()).await?;
    if score > 80 {
        let _: () = ctx.execute_task(ask_risk_team, plan_id.clone()).await?;
        let approved: Option<bool> = ctx.wait_for_event_with_timeout("reviewed", DAY * 2).await?;
        if approved != Some(true) {
            return Ok("refused".to_string());
        }
    }

    // 2. Charge the card. If it is declined, wait for a new card and try again.
    let mut paid: Option<String> = None;
    for attempt in 1..=3 {
        if attempt > 1 {
            let notice = tell("Your card was declined. Please check it.");
            let _: () = ctx.execute_task(email_customer, notice).await?;
            let _: Option<String> = ctx
                .wait_for_event_with_timeout("card_updated", DAY * 3)
                .await?;
        }
        let payment_id = format!("{plan_id}-{attempt}");
        if ctx.execute_task(charge_plan, payment_id.clone()).await? {
            paid = Some(payment_id);
            break;
        }
    }
    let Some(payment_id) = paid else {
        let _: () = ctx.execute_task(suspend_plan, plan_id.clone()).await?;
        return Ok("suspended".to_string());
    };
    let _: () = ctx
        .execute_task(email_customer, tell("Thank you for your payment"))
        .await?;

    // 3. The customer can ask for a refund for 30 days.
    let refund: Option<String> = ctx.wait_for_event_with_timeout("refund", DAY * 30).await?;
    if refund.is_none() {
        return Ok("paid".to_string());
    }
    let _: () = ctx.execute_task(refund_plan, payment_id).await?;
    let _: () = ctx
        .execute_task(email_customer, tell("Your money is on its way"))
        .await?;
    Ok("refunded".to_string())
}
// [end:renewal]
