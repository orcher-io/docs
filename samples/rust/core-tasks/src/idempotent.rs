//! Tasks that are safe to run more than once.

use orcher_sdk::prelude::*;

/// Stands in for a payment provider's client.
mod provider {
    use orcher_sdk::prelude::Result;

    pub async fn charge(cents: u64, key: &str) -> Result<String> {
        println!("charge {cents} with key {key}");
        Ok(format!("ch_{key}"))
    }

    pub async fn find_payout(reference: &str) -> Result<Option<String>> {
        println!("look up {reference}");
        Ok(None)
    }

    pub async fn pay_out(cents: u64, reference: &str) -> Result<String> {
        println!("pay out {cents} for {reference}");
        Ok(format!("po_{reference}"))
    }
}

// [start:key]
#[derive(Serialize, Deserialize)]
pub struct Order {
    pub id: String,
    pub cents: u64,
}

#[task(retry = 5)]
pub async fn charge_order(_ctx: TaskContext, order: Order) -> Result<String> {
    // The same on every attempt, because it comes from the order.
    let key = format!("order-{}", order.id);
    provider::charge(order.cents, &key).await
}
// [end:key]

// [start:workflow-key]
#[derive(Serialize, Deserialize)]
pub struct Donation {
    pub key: String,
    pub cents: u64,
}

#[task(retry = 5)]
pub async fn charge_once(_ctx: TaskContext, donation: Donation) -> Result<String> {
    provider::charge(donation.cents, &donation.key).await
}

#[workflow]
async fn donate(ctx: WorkflowContext, cents: u64) -> Result<String> {
    // The same each time this workflow is replayed.
    let key = ctx.random().uuid().to_string();
    ctx.execute_task(charge_once, Donation { key, cents }).await
}
// [end:workflow-key]

// [start:look-up]
#[derive(Serialize, Deserialize)]
pub struct Invoice {
    pub id: String,
    pub cents: u64,
}

#[task(retry = 5)]
pub async fn pay_seller(_ctx: TaskContext, invoice: Invoice) -> Result<String> {
    // An earlier attempt may have paid and then lost its worker.
    if let Some(payout_id) = provider::find_payout(&invoice.id).await? {
        return Ok(payout_id);
    }
    provider::pay_out(invoice.cents, &invoice.id).await
}
// [end:look-up]
