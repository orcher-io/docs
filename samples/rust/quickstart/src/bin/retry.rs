//! Step 5 of the quickstart: the task `ship` fails twice, and is retried.
#![allow(dead_code)]

use orcher_sdk::prelude::*;

// [start:ship]
#[task]
async fn ship(ctx: TaskContext, order_id: String) -> Result<String> {
    if ctx.attempt() < 3 {
        println!("attempt {} to ship {order_id} failed", ctx.attempt());
        let error = orcher_sdk::error::TaskError::application("CarrierDown", "the carrier doesn't answer");
        return Err(error.into());
    }
    println!("shipped {order_id}");
    Ok(format!("shipped {order_id}"))
}
// [end:ship]

fn main() {}
