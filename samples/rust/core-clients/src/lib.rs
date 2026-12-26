//! Code outside a workflow: serving actors, shown in content/guides/core/actors.

use orcher_sdk::prelude::*;

// [start:actor-worker]
#[actor(name = "ShoppingCart")]
pub struct ShoppingCart;

#[operations]
impl ShoppingCart {
    #[operation(exclusive)]
    pub async fn clear(ctx: ActorContext) -> Result<bool> {
        ctx.state().delete("cart").await
    }
}

pub async fn run_worker() -> Result<()> {
    // Every #[actor] linked into the binary is registered.
    let worker = Worker::builder()
        .server_url("http://localhost:50051")
        .task_queue("carts")
        .build()
        .await?;
    worker.run().await
}
// [end:actor-worker]
