//! An agent that finds and orders a spare part: content/guides/use-cases/ai-agents.mdx.
use orcher_sdk::prelude::*;
use std::time::Duration;

#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "action", rename_all = "snake_case")]
enum Step {
    LookUp { text: String },
    Order { text: String, cents: u64 },
}

async fn ask_your_model(notes: &[String]) -> Result<Step> {
    // Stands in for your model. Send it the notes and the list of steps it may choose.
    if notes.len() == 1 || notes[0].starts_with("lost") {
        let text = "Who has this pump in stock?".to_string();
        return Ok(Step::LookUp { text });
    }
    let refused = notes.last().is_some_and(|note| note.starts_with("Refused"));
    let (text, cents) = if refused {
        ("Sund, tomorrow".to_string(), 90_000)
    } else {
        ("Nord, today".to_string(), 240_000)
    };
    Ok(Step::Order { text, cents })
}

// [start:model]
#[task(retry = 5)]
async fn choose_step(ctx: TaskContext, notes: Vec<String>) -> Result<Step> {
    // The model reads all notes and answers with one step.
    let step = ask_your_model(&notes).await?;
    println!("model: {step:?}");
    ctx.record_usage(1200, 80).cost(0.0048, "USD")?;
    Ok(step)
}
// [end:model]

#[task(retry = 3)]
async fn look_up(_ctx: TaskContext, question: String) -> Result<String> {
    // Search your suppliers here.
    println!("looked up: {question}");
    Ok("Nord has it today for 2,400 euros. Sund has it tomorrow for 900.".to_string())
}

#[derive(Clone, Serialize, Deserialize)]
struct PartOrder {
    order_id: String,
    offer: String,
}

#[task(retry = 10)]
async fn ask_manager(_ctx: TaskContext, order: PartOrder) -> Result<()> {
    // Send a message with two buttons here. They send the event with this order ID.
    println!("{}: please approve {}", order.order_id, order.offer);
    Ok(())
}

// [start:order]
#[task(retry = 10)]
async fn order_part(_ctx: TaskContext, order: PartOrder) -> Result<String> {
    // Send the order ID along, so that the supplier takes a second try for the same order.
    println!("{}: ordered from {}", order.order_id, order.offer);
    Ok(format!("ordered from {}", order.offer))
}
// [end:order]

// [start:agent]
#[workflow]
async fn find_part(ctx: WorkflowContext, problem: String) -> Result<String> {
    let mut notes = vec![problem];

    for number in 1..=30 {
        // 1. The model reads the notes and chooses one step.
        let (offer, cents) = match ctx.execute_task(choose_step, notes.clone()).await? {
            // 2. A question: find the answer, and let the model read it.
            Step::LookUp { text } => {
                notes.push(ctx.execute_task(look_up, text).await?);
                continue;
            }
            Step::Order { text, cents } => (text, cents),
        };

        // 3. An order: over 1,000 euros, a manager must say yes within two hours.
        let order_id = format!("{}-{number}", ctx.workflow_id());
        let order = PartOrder { order_id, offer };
        if cents > 100_000 {
            let _: () = ctx.execute_task(ask_manager, order.clone()).await?;
            let event = format!("approved-{}", order.order_id);
            let two_hours = Duration::from_secs(2 * 60 * 60);
            let approved: Option<bool> = ctx.wait_for_event_with_timeout(&event, two_hours).await?;
            if approved != Some(true) {
                notes.push(format!("Refused by the manager: {}", order.offer));
                continue;
            }
        }
        return ctx.execute_task(order_part, order).await;
    }

    Ok("a person must take over".to_string())
}
// [end:agent]
