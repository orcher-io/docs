//! Loading data every night: content/guides/use-cases/data-processing/index.mdx.
use orcher_sdk::error::WorkflowError;
use orcher_sdk::prelude::*;
use std::time::Duration;

#[derive(Serialize, Deserialize)]
struct Night {
    day: String,
    shops: Vec<String>,
}

#[derive(Serialize, Deserialize)]
struct ShopFile {
    day: String,
    shop: String,
}

#[task(retry = 10)]
async fn list_shops(_ctx: TaskContext, day: String) -> Result<Night> {
    // The schedule always says "yesterday". Look up which date that is, and
    // read from your database which shops were open.
    let day = match day.as_str() {
        "yesterday" => "2026-12-25".to_string(),
        _ => day,
    };
    let shops = ["oslo", "bergen", "paris", "lagos"]
        .map(String::from)
        .to_vec();
    Ok(Night { day, shops })
}

// [start:load]
#[task(retry = 5)]
async fn load_shop(_ctx: TaskContext, file: ShopFile) -> Result<()> {
    if file.shop == "lagos" {
        return Err(Error::Other("the file has no prices".to_string()));
    }
    // In one database transaction:
    // 1. Delete the rows of this shop and day from the draft table.
    // 2. Copy the rows of the file into the draft table.
    // 3. Put rows that make no sense, such as a price below zero, into a
    //    table of their own, so that someone can look at them.
    println!("{} {}: loaded", file.day, file.shop);
    Ok(())
}
// [end:load]

#[task(retry = 10)]
async fn tell_data_team(_ctx: TaskContext, text: String) -> Result<()> {
    // Send a message to the people who can repair a file.
    println!("{text}");
    Ok(())
}

#[task(retry = 10)]
async fn publish_day(_ctx: TaskContext, day: String) -> Result<()> {
    // Copy the day from the draft table to the table that the buyers see.
    // Replace what is there for this day, in one database transaction.
    println!("{day}: published");
    Ok(())
}

#[task(retry = 10)]
async fn tell_buyers(_ctx: TaskContext, text: String) -> Result<()> {
    // Send an email to the buyers.
    println!("{text}");
    Ok(())
}

// [start:nightly]
#[workflow]
async fn nightly_sales(ctx: WorkflowContext, day: String) -> Result<Vec<String>> {
    let Night { day, shops } = ctx.execute_task(list_shops, day).await?;

    // 1. Load the files of all shops at the same time.
    let mut missing = load_shops(&ctx, &day, shops).await?;

    // 2. Some files are broken. Give the data team two hours to repair them,
    //    and then load only those again.
    if !missing.is_empty() {
        let text = format!("{day}: please repair the files of {missing:?}");
        let _: () = ctx.execute_task(tell_data_team, text).await?;
        let two_hours = Duration::from_secs(2 * 60 * 60);
        let _: Option<String> = ctx.wait_for_event_with_timeout("repaired", two_hours).await?;
        missing = load_shops(&ctx, &day, missing).await?;
    }

    // 3. Only now do the buyers see the new day, all shops at once.
    let _: () = ctx.execute_task(publish_day, day.clone()).await?;
    let text = format!("{day}: the sales are ready, missing shops: {missing:?}");
    let _: () = ctx.execute_task(tell_buyers, text).await?;
    Ok(missing)
}

/// Loads the files of these shops, and returns the shops that failed.
async fn load_shops(ctx: &WorkflowContext, day: &str, shops: Vec<String>) -> Result<Vec<String>> {
    let calls = shops.iter().map(|shop| {
        let file = ShopFile {
            day: day.to_string(),
            shop: shop.clone(),
        };
        ctx.execute_task::<_, _, ()>(load_shop, file)
    });
    let results = futures::future::join_all(calls).await;

    let mut failed = Vec::new();
    for (shop, result) in shops.into_iter().zip(results) {
        match result {
            Ok(()) => {}
            Err(Error::Workflow(WorkflowError::TaskFailed { .. })) => failed.push(shop),
            Err(other) => return Err(other),
        }
    }
    Ok(failed)
}
// [end:nightly]
