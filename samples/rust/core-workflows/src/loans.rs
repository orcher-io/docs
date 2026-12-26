//! A process that takes weeks: content/guides/patterns/long-running/index.mdx.
use orcher_sdk::prelude::*;
use std::time::Duration;

#[derive(Serialize, Deserialize)]
struct Message {
    to: String,
    text: String,
}

impl Message {
    fn new(to: &str, text: impl Into<String>) -> Self {
        Self {
            to: to.to_string(),
            text: text.into(),
        }
    }
}

#[task(retry = 20)]
async fn tell(_ctx: TaskContext, message: Message) -> Result<()> {
    // Send an email, or a message in your office chat.
    println!("to the {}: {}", message.to, message.text);
    Ok(())
}

#[task(retry = 20)]
async fn check_credit(_ctx: TaskContext, documents: String) -> Result<u32> {
    // Ask the credit agency. Return the score.
    println!("credit checked with {documents}");
    Ok(712)
}

#[task(retry = 20)]
async fn pay_out(_ctx: TaskContext, loan_id: String) -> Result<()> {
    // Tell the bank to send the money. Use the loan ID as the payment reference,
    // so that a second try doesn't pay twice.
    println!("loan {loan_id} paid out");
    Ok(())
}

// [start:loan]
const DAY: Duration = Duration::from_secs(24 * 60 * 60);

#[workflow]
async fn business_loan(ctx: WorkflowContext, loan_id: String) -> Result<String> {
    // 1. Ask for the documents, and remind the customer every 5 days.
    let mut documents: Option<String> = None;
    for text in [
        "Send us your documents",
        "We still need them",
        "Last reminder",
    ] {
        let _: () = ctx
            .execute_task(tell, Message::new("customer", text))
            .await?;
        documents = ctx
            .wait_for_event_with_timeout("documents", DAY * 5)
            .await?;
        if documents.is_some() {
            break;
        }
    }
    let Some(documents) = documents else {
        return Ok("no documents".to_string());
    };

    // 2. Check the credit, and let a person decide. After 2 days, ask the manager.
    let score: u32 = ctx.execute_task(check_credit, documents).await?;
    let mut approved: Option<bool> = None;
    for person in ["loan officer", "manager"] {
        let question = format!("Loan {loan_id}, score {score}. Do we approve it?");
        let _: () = ctx
            .execute_task(tell, Message::new(person, question))
            .await?;
        approved = ctx.wait_for_event_with_timeout("decision", DAY * 2).await?;
        if approved.is_some() {
            break;
        }
    }
    if approved != Some(true) {
        let _: () = ctx
            .execute_task(tell, Message::new("customer", "We can't offer a loan"))
            .await?;
        return Ok("declined".to_string());
    }

    // 3. The offer is good for 30 days.
    let _: () = ctx
        .execute_task(tell, Message::new("customer", "Please sign the offer"))
        .await?;
    let signed: Option<String> = ctx.wait_for_event_with_timeout("signed", DAY * 30).await?;
    if signed.is_none() {
        return Ok("offer expired".to_string());
    }

    // 4. Send the money.
    let _: () = ctx.execute_task(pay_out, loan_id).await?;
    Ok("paid out".to_string())
}
// [end:loan]
