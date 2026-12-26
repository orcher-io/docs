//! A customer imports a file: content/guides/learning/data-engineers/etl-pipelines.mdx.
use orcher_sdk::error::WorkflowError;
use orcher_sdk::prelude::*;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;

const BATCH: u64 = 5_000;

#[derive(Serialize, Deserialize)]
struct Check {
    rows: u64,
    bad: u64,
}

#[task(retry = 3, timeout_mins = 10)]
async fn check_file(_ctx: TaskContext, file: String) -> Result<Check> {
    // Read the whole file once. Write the rows that can't be imported to a
    // second file, with the reason for each, so that the customer can see them.
    let bad = if file.starts_with("clean") { 0 } else { 12 };
    Ok(Check { rows: 23_000, bad })
}

// [start:batch]
#[derive(Serialize, Deserialize)]
struct Batch {
    file: String,
    first: u64,
}

#[task(retry = 5)]
async fn save_rows(_ctx: TaskContext, batch: Batch) -> Result<()> {
    if batch.file.contains("broken") && batch.first == 10_000 {
        return Err(Error::Other("the database refuses these rows".to_string()));
    }
    // In one database transaction:
    // 1. Read the next 5,000 rows of the file, starting at this one.
    // 2. Save the good ones, each with the name of the file and its row number.
    //    Skip a row that is already there (ON CONFLICT DO NOTHING).
    println!("{}: saved from row {}", batch.file, batch.first);
    Ok(())
}
// [end:batch]

#[task(retry = 10)]
async fn remove_rows(_ctx: TaskContext, file: String) -> Result<()> {
    // Delete every row that was saved with the name of this file.
    println!("{file}: removed all rows");
    Ok(())
}

#[task(retry = 5)]
async fn send_mail(_ctx: TaskContext, text: String) -> Result<()> {
    println!("{text}");
    Ok(())
}

// [start:import]
#[derive(Serialize, Deserialize)]
struct Progress {
    done: u64,
    total: u64,
}

#[workflow]
async fn import_file(ctx: WorkflowContext, file: String) -> Result<String> {
    let day = Duration::from_secs(24 * 60 * 60);

    // 1. Check all rows before the first one is saved.
    let check: Check = ctx.execute_task(check_file, file.clone()).await?;
    let total = check.rows;
    let saved = Arc::new(AtomicU64::new(0));
    let counter = saved.clone();
    ctx.register_query_handler("progress", move || Progress {
        done: counter.load(Ordering::Relaxed),
        total,
    });

    // 2. Some rows are bad. Let the customer decide, for up to a week.
    if check.bad > 0 {
        let bad = check.bad;
        let text = format!("{file}: {bad} rows can't be imported. Go on without them?");
        let _: () = ctx.execute_task(send_mail, text).await?;
        let answer: Option<String> = ctx.wait_for_event_with_timeout("answer", 7 * day).await?;
        if answer.as_deref() != Some("go on") {
            return Ok("stopped".to_string());
        }
    }

    // 3. Save the rows, one batch after the other.
    let mut first = 0;
    while first < total {
        let file = file.clone();
        let batch = Batch {
            file: file.clone(),
            first,
        };
        match ctx.execute_task::<_, _, ()>(save_rows, batch).await {
            Ok(()) => {}
            Err(Error::Workflow(WorkflowError::TaskFailed { .. })) => {
                // Half an import helps nobody, so take back the other batches.
                let text = format!("{file}: nothing was imported");
                let _: () = ctx.execute_task(remove_rows, file).await?;
                let _: () = ctx.execute_task(send_mail, text).await?;
                return Ok("failed".to_string());
            }
            Err(other) => return Err(other),
        }
        first = (first + BATCH).min(total);
        saved.store(first, Ordering::Relaxed);
    }

    // 4. It was the wrong file? The customer has a day to undo it.
    let text = format!("{file}: done. You can undo it for a day.");
    let _: () = ctx.execute_task(send_mail, text).await?;
    let undo: Option<bool> = ctx.wait_for_event_with_timeout("undo", day).await?;
    if undo.is_none() {
        return Ok("imported".to_string());
    }
    let _: () = ctx.execute_task(remove_rows, file).await?;
    Ok("undone".to_string())
}
// [end:import]
