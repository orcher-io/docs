//! The samples for content/guides/use-cases/ai-agents.mdx.

use std::time::Duration;

use orcher_sdk::prelude::*;

async fn call_model(prompt: &str) -> Result<String> {
    // Send the prompt to your model provider here and return its answer.
    Ok(format!("A reply to: {prompt}"))
}

// [start:agent]
// A failed call is retried: up to five attempts in all, a second before the
// first retry and twice as long before each one after.
#[task(
    retry_policy(max_attempts = 5, initial_interval = 1, backoff_coefficient = 2.0),
)]
pub async fn draft_reply(_ctx: TaskContext, ticket_id: String) -> Result<String> {
    call_model(&format!("draft a reply to {ticket_id}")).await
}

#[derive(Serialize, Deserialize)]
pub struct Email {
    pub ticket_id: String,
    pub reply: String,
}

// A tool with a side effect.
#[task(retry = 3)]
pub async fn send_reply(_ctx: TaskContext, email: Email) -> Result<String> {
    // Send the email here.
    Ok(format!("sent the reply to {}", email.ticket_id))
}

#[workflow(name = "support-agent")]
pub async fn support_agent(ctx: WorkflowContext, ticket_id: String) -> Result<String> {
    let draft: String = ctx.execute_task(draft_reply, ticket_id.clone()).await?;

    // Wait for a person to approve the draft. The engine keeps the wait and its
    // deadline, so no worker has to stay up for it.
    let reviewer: Option<String> = ctx
        .wait_for_event_with_timeout("approve", Duration::from_secs(24 * 60 * 60))
        .await?;
    let Some(reviewer) = reviewer else {
        return Ok(format!("no approval for {ticket_id}; the reply was not sent"));
    };

    let email = Email {
        ticket_id,
        reply: draft,
    };
    let sent: String = ctx.execute_task(send_reply, email).await?;
    Ok(format!("{sent}, approved by {reviewer}"))
}
// [end:agent]

#[derive(Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Step {
    Answer { text: String },
    Tool { tool: String, query: String },
}

#[derive(Serialize, Deserialize)]
pub struct Notes {
    pub goal: String,
    pub notes: Vec<String>,
}

#[derive(Serialize, Deserialize)]
pub struct ToolCall {
    pub tool: String,
    pub query: String,
}

#[task(retry = 5)]
pub async fn next_step(_ctx: TaskContext, input: Notes) -> Result<Step> {
    // Ask your model for the next tool call, or for the final answer.
    if input.notes.len() >= 2 {
        return Ok(Step::Answer {
            text: format!("answer to {}", input.goal),
        });
    }
    Ok(Step::Tool {
        tool: "search".to_string(),
        query: format!("{} ({})", input.goal, input.notes.len()),
    })
}

#[task(retry = 3)]
pub async fn run_tool(_ctx: TaskContext, call: ToolCall) -> Result<String> {
    // Run the tool here: a search, a database query, an API call.
    Ok(format!("{} results for {}", call.tool, call.query))
}

#[task(retry = 5)]
pub async fn summarize(_ctx: TaskContext, input: Notes) -> Result<String> {
    // Ask your model to condense the notes into what the next steps need.
    Ok(format!("{} notes on {}", input.notes.len(), input.goal))
}

// [start:loop]
// Steps in one run before it starts over with a summary.
const STEPS_PER_RUN: u32 = 50;

#[derive(Serialize, Deserialize)]
pub struct ResearchInput {
    pub goal: String,
    pub summary: Option<String>,
    pub steps: u32,
}

#[workflow(name = "research")]
pub async fn research(
    ctx: WorkflowContext,
    input: ResearchInput,
) -> Result<Option<String>> {
    let goal = input.goal;
    let mut steps = input.steps;
    // A restarted run starts from the summary instead of every earlier note.
    let mut notes: Vec<String> = input.summary.into_iter().collect();

    // Clients read this with handle.query("progress").
    ctx.set_state("steps", &steps)?;
    let reader = ctx.clone();
    ctx.register_query_handler("progress", move || {
        let steps = reader.get_state::<u32>("steps").ok().flatten().unwrap_or(0);
        serde_json::json!({ "steps": steps })
    });

    for _ in 0..STEPS_PER_RUN {
        let input = Notes {
            goal: goal.clone(),
            notes: notes.clone(),
        };
        match ctx.execute_task(next_step, input).await? {
            Step::Answer { text } => return Ok(Some(text)),
            Step::Tool { tool, query } => {
                let call = ToolCall { tool, query };
                let found: String = ctx.execute_task(run_tool, call).await?;
                notes.push(found);
            }
        }
        steps += 1;
        ctx.set_state("steps", &steps)?;
    }

    // Carry on in a new run of the same workflow id, with an empty history.
    let summary: String = ctx
        .execute_task(summarize, Notes { goal: goal.clone(), notes })
        .await?;
    let next = ResearchInput {
        goal,
        summary: Some(summary),
        steps,
    };
    ctx.restart_fresh_with(next, None)?;
    Ok(None)
}
// [end:loop]
