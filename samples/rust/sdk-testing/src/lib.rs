//! The samples for content/guides/sdk/rust/testing.mdx: a workflow and the
//! unit tests for it.

// [start:workflow]
use std::time::Duration;

use orcher_sdk::error::WorkflowError;
use orcher_sdk::prelude::*;

const DAY: Duration = Duration::from_secs(24 * 60 * 60);

#[derive(Clone, Serialize, Deserialize)]
pub struct Batch {
    pub id: String,
    pub shops: Vec<String>,
}

#[task(retry = 10)]
pub async fn stop_sales(_ctx: TaskContext, batch: String) -> Result<()> {
    let _ = batch; // Block the batch at every checkout.
    Ok(())
}

#[task(retry = 3)]
pub async fn order_lab_test(_ctx: TaskContext, batch: String) -> Result<String> {
    Ok(format!("lab-{batch}")) // Send a sample to the laboratory.
}

/// Asks one shop to clear its shelves, and returns the number of jars.
#[workflow]
pub async fn clear_shop(ctx: WorkflowContext, shop: String) -> Result<u32> {
    ctx.execute_task(call_shop, shop).await
}

#[task(retry = 5)]
pub async fn call_shop(ctx: TaskContext, shop: String) -> Result<u32> {
    ctx.heartbeat_with_details(Some(format!("calling {shop}")))
        .await?;
    Ok(0) // Call the shop.
}

/// Stops the sale, waits for the laboratory, and clears the shops.
#[workflow]
pub async fn recall(ctx: WorkflowContext, batch: Batch) -> Result<String> {
    let () = ctx.execute_task(stop_sales, batch.id.clone()).await?;

    let lab: Result<String> = ctx.execute_task(order_lab_test, batch.id).await;
    let safe = match lab {
        Ok(_) => ctx
            .wait_for_event_with_timeout::<bool>("lab_result", 3 * DAY)
            .await?
            .unwrap_or(false), // No answer counts as dangerous.
        Err(Error::Workflow(WorkflowError::TaskFailed { .. })) => false,
        Err(other) => return Err(other),
    };
    if safe {
        return Ok("nothing found".to_string());
    }

    let mut jars = 0;
    for shop in batch.shops {
        let cleared: u32 = ctx.execute_child_workflow("clear_shop", shop).await?;
        jars += cleared;
    }
    Ok(format!("{jars} jars back"))
}
// [end:workflow]

#[cfg(test)]
mod tests {
    // [start:setup]
    use super::*;
    use orcher_sdk::testing::{MockRegistry, MockTaskBuilder, TestWorkflowExecutor};
    use orcher_sdk::workflow::WorkflowExecution;
    use std::sync::{Arc, RwLock};

    type Mocks = Arc<RwLock<MockRegistry>>;

    fn mock(mocks: &Mocks, name: &str) -> MockTaskBuilder {
        MockTaskBuilder::new(name.to_string(), mocks.clone())
    }

    fn run() -> WorkflowExecution {
        WorkflowExecution::new(
            "recall-B-207".to_string(), // workflow ID
            "run-1".to_string(),        // run ID
            "recall".to_string(),
            "default".to_string(), // namespace
            "recalls".to_string(), // task queue
        )
    }

    fn batch() -> Batch {
        Batch {
            id: "B-207".to_string(),
            shops: vec!["Bergen".to_string(), "Oslo".to_string()],
        }
    }

    /// Tasks and child workflows that all go well.
    fn all_well() -> (Mocks, Mocks) {
        let (tasks, children) = (Mocks::default(), Mocks::default());
        mock(&tasks, "stop_sales").returns(());
        mock(&tasks, "order_lab_test").returns("lab-1");
        mock(&children, "clear_shop").returns_seq(vec![40, 25]);
        (tasks, children)
    }
    // [end:setup]

    // [start:event]
    #[tokio::test]
    async fn a_safe_batch_is_not_recalled() -> Result<()> {
        let (tasks, _) = all_well();
        let mut executor =
            TestWorkflowExecutor::new(tasks).with_event_after(2 * DAY, "lab_result", true);

        let result: String = executor.execute_workflow(recall, run(), batch()).await?;

        assert_eq!(result, "nothing found");
        assert_eq!(executor.elapsed(), 2 * DAY);
        Ok(())
    }
    // [end:event]

    // [start:deadline]
    #[tokio::test]
    async fn no_answer_means_recall() -> Result<()> {
        let (tasks, children) = all_well();
        let mut executor = TestWorkflowExecutor::new(tasks).with_child_mocks(children);

        let result: String = executor.execute_workflow(recall, run(), batch()).await?;

        assert_eq!(result, "65 jars back");
        assert_eq!(executor.elapsed(), 3 * DAY);
        Ok(())
    }
    // [end:deadline]

    // [start:failure]
    #[tokio::test]
    async fn a_laboratory_that_is_down_means_recall() -> Result<()> {
        let (tasks, children) = all_well();
        mock(&tasks, "order_lab_test").fails_with("the laboratory does not answer");

        let result: String = TestWorkflowExecutor::new(tasks)
            .with_child_mocks(children)
            .execute_workflow(recall, run(), batch())
            .await?;

        assert_eq!(result, "65 jars back");
        Ok(())
    }
    // [end:failure]

    // [start:task]
    #[tokio::test]
    async fn the_call_reports_which_shop() -> Result<()> {
        use orcher_sdk::testing::TestTaskContext;

        let (ctx, probe) = TestTaskContext::new().attempt(2).build();
        // `#[task]` keeps the body as `<name>_impl`.
        call_shop_impl(ctx, "Oslo".to_string()).await?;

        let details: Vec<String> = probe.heartbeat_details()?;
        assert_eq!(details, ["calling Oslo"]);
        Ok(())
    }
    // [end:task]

    // [start:replay]
    #[tokio::test]
    #[ignore = "needs exported runs"]
    async fn open_runs_still_replay() -> Result<()> {
        let report = orcher_sdk::testing::replay_histories("histories").await?;
        report.assert_replays();
        Ok(())
    }
    // [end:replay]

    // [start:actor]
    mod actors {
        use orcher_sdk::actor::testing::create_test_context;
        use orcher_sdk::prelude::*;

        #[actor]
        pub struct Counter;

        #[operations]
        impl Counter {
            #[operation(exclusive)]
            pub async fn add(ctx: ActorContext, delta: i64) -> Result<i64> {
                let count = ctx.state().get::<i64>("count").await?.unwrap_or(0) + delta;
                ctx.state().set("count", &count).await?;
                Ok(count)
            }
        }

        #[tokio::test]
        async fn adds_up() -> Result<()> {
            // In-memory state, no server.
            let ctx = create_test_context("Counter", "counter-1").await;
            // `#[operations]` keeps each body as `<name>_impl`.
            assert_eq!(Counter::add_impl(ctx.clone(), 5).await?, 5);
            assert_eq!(Counter::add_impl(ctx, 2).await?, 7);
            Ok(())
        }
    }
    // [end:actor]
}
