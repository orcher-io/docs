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

#[derive(Serialize, Deserialize)]
struct LaptopOrder {
    name: String,
    model: String,
}

#[task(retry = 20)]
async fn tell(_ctx: TaskContext, message: Message) -> Result<()> {
    // Send an email, or a message in your office chat.
    println!("to the {}: {}", message.to, message.text);
    Ok(())
}

#[task(retry = 20)]
async fn order_laptop(_ctx: TaskContext, order: LaptopOrder) -> Result<()> {
    // Use the name as the order reference, so that a second try doesn't order twice.
    println!("ordered for {}: {}", order.name, order.model);
    Ok(())
}

#[task(retry = 20)]
async fn days_until_start(_ctx: TaskContext, _name: String) -> Result<u32> {
    // Read the start date from your HR system. Return the days until then.
    Ok(21)
}

#[task(retry = 20)]
async fn create_accounts(_ctx: TaskContext, name: String) -> Result<()> {
    // Create the email address, and give access to your tools.
    println!("accounts created for {name}");
    Ok(())
}

// [start:hire]
const DAY: Duration = Duration::from_secs(24 * 60 * 60);

#[workflow]
async fn new_hire(ctx: WorkflowContext, name: String) -> Result<String> {
    // 1. Send the contract, and remind the new hire every 5 days.
    let mut signed: Option<String> = None;
    for text in [
        "Please sign your contract",
        "We still need your signature",
        "Last reminder",
    ] {
        let _: () = ctx
            .execute_task(tell, Message::new("new hire", text))
            .await?;
        signed = ctx.wait_for_event_with_timeout("signed", DAY * 5).await?;
        if signed.is_some() {
            break;
        }
    }
    if signed.is_none() {
        return Ok("not signed".to_string());
    }

    // 2. Ask the manager which laptop to order. After 2 days, ask the department head.
    let mut laptop: Option<String> = None;
    for person in ["manager", "department head"] {
        let question = format!("Which laptop does {name} need?");
        let _: () = ctx
            .execute_task(tell, Message::new(person, question))
            .await?;
        laptop = ctx.wait_for_event_with_timeout("laptop", DAY * 2).await?;
        if laptop.is_some() {
            break;
        }
    }
    let model = laptop.unwrap_or_else(|| "standard".to_string());
    let order = LaptopOrder {
        name: name.clone(),
        model,
    };
    let _: () = ctx.execute_task(order_laptop, order).await?;

    // 3. Sleep until the first day.
    let days: u32 = ctx.execute_task(days_until_start, name.clone()).await?;
    ctx.sleep(DAY * days).await?;
    let _: () = ctx.execute_task(create_accounts, name.clone()).await?;

    // 4. A month later, remind the manager to talk to them.
    ctx.sleep(DAY * 30).await?;
    let reminder = format!("{name} started a month ago. How is it going?");
    let _: () = ctx
        .execute_task(tell, Message::new("manager", reminder))
        .await?;
    Ok("settled in".to_string())
}
// [end:hire]
