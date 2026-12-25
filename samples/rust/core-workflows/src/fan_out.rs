//! Many tasks at once: content/guides/patterns/fan-out-fan-in/index.mdx.

// [start:invoices]
use orcher_sdk::error::WorkflowError;
use orcher_sdk::prelude::*;

#[task(retry = 3)]
async fn send_invoice(_ctx: TaskContext, customer: String) -> Result<()> {
    // Send the invoice here.
    if !customer.contains('@') {
        return Err(Error::Other(format!("{customer} is not an address")));
    }
    Ok(())
}

#[workflow]
async fn send_invoices(ctx: WorkflowContext, customers: Vec<String>) -> Result<Vec<String>> {
    // Fan out: start every task. Fan in: wait until all have ended.
    let calls = customers
        .iter()
        .map(|customer| ctx.execute_task::<_, _, ()>(send_invoice, customer.clone()));
    let results = futures::future::join_all(calls).await;

    let mut failed = Vec::new();
    for (customer, result) in customers.into_iter().zip(results) {
        match result {
            Ok(()) => {}
            Err(Error::Workflow(WorkflowError::TaskFailed { .. })) => failed.push(customer),
            Err(other) => return Err(other),
        }
    }
    Ok(failed)
}
// [end:invoices]
