//! Many tasks at once: content/guides/patterns/fan-out-fan-in/index.mdx.
use orcher_sdk::error::WorkflowError;
use orcher_sdk::prelude::*;

#[derive(Serialize, Deserialize)]
struct Account {
    customer: String,
    month: String,
}

#[task(retry = 10)]
async fn list_customers(_ctx: TaskContext, _month: String) -> Result<Vec<String>> {
    // Read the IDs of the customers to bill from your database.
    Ok(["maria", "daniel", "sofia", "kim", "no-money"]
        .map(String::from)
        .to_vec())
}

#[task(retry = 10)]
async fn create_invoice(_ctx: TaskContext, account: Account) -> Result<String> {
    // Add up what the customer used, and save the invoice under this ID.
    // A second try finds the invoice and leaves it as it is.
    Ok(format!("{}-{}", account.month, account.customer))
}

#[task(retry = 5)]
async fn pay_invoice(_ctx: TaskContext, invoice_id: String) -> Result<()> {
    // Charge the card. Send the invoice ID along, so that nobody pays twice.
    if invoice_id.ends_with("no-money") {
        return Err(Error::Other("card declined".to_string()));
    }
    println!("{invoice_id} paid");
    Ok(())
}

#[task(retry = 10)]
async fn tell_finance(_ctx: TaskContext, text: String) -> Result<()> {
    // Send an email to the finance team.
    println!("{text}");
    Ok(())
}

// [start:billing]
#[workflow]
async fn month_end_billing(ctx: WorkflowContext, month: String) -> Result<Vec<String>> {
    let customers: Vec<String> = ctx.execute_task(list_customers, month.clone()).await?;

    // 1. Fan out: make every invoice at once. Fan in: wait for all of them.
    let calls = customers.iter().map(|customer| {
        let account = Account {
            customer: customer.clone(),
            month: month.clone(),
        };
        ctx.execute_task::<_, _, String>(create_invoice, account)
    });
    let invoices: Vec<String> = futures::future::try_join_all(calls).await?;

    // 2. Nobody is charged until the finance team has looked at the invoices.
    let text = format!("{month}: {} invoices are ready", invoices.len());
    let _: () = ctx.execute_task(tell_finance, text).await?;
    let _: String = ctx.wait_for_event("approved").await?;

    // 3. Fan out again: charge every customer at once.
    let calls = invoices
        .iter()
        .map(|id| ctx.execute_task::<_, _, ()>(pay_invoice, id.clone()));
    let results = futures::future::join_all(calls).await;

    // A customer who can't pay doesn't stop the others.
    let mut unpaid = Vec::new();
    for (invoice, result) in invoices.into_iter().zip(results) {
        match result {
            Ok(()) => {}
            Err(Error::Workflow(WorkflowError::TaskFailed { .. })) => unpaid.push(invoice),
            Err(other) => return Err(other),
        }
    }

    let text = format!("{month}: unpaid {unpaid:?}");
    let _: () = ctx.execute_task(tell_finance, text).await?;
    Ok(unpaid)
}
// [end:billing]
