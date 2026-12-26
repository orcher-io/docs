//! One order, four teams: content/guides/use-cases/distributed-systems/index.mdx.
use orcher_sdk::error::WorkflowError;
use orcher_sdk::prelude::*;
use std::time::Duration;

#[task(retry = 10)]
async fn update_system(_ctx: TaskContext, text: String) -> Result<()> {
    // Call the team's own system here. A real team has a task for each call.
    println!("{text}");
    Ok(())
}

// [start:connect]
#[workflow]
async fn connect_office(ctx: WorkflowContext, office: String) -> Result<String> {
    // 1. The network team reserves a line to the building.
    let line: String = ctx
        .execute_child_workflow("reserve_line", office.clone())
        .task_queue("network")
        .await?;

    // 2. The warehouse and the technicians work at the same time, for days.
    let router = ctx
        .start_child_workflow("ship_router", office.clone())
        .task_queue("warehouse")
        .await?;
    let visit = ctx
        .start_child_workflow("send_technician", office.clone())
        .workflow_id(format!("{office}-visit"))
        .task_queue("technicians")
        .await?;
    let _: () = router.result().await?;
    let answer: String = visit.result().await?;

    // 3. The line can't be built: give back what the teams did so far.
    if answer == "impossible" {
        let _: () = ctx
            .execute_child_workflow("take_back_router", office)
            .task_queue("warehouse")
            .await?;
        let _: () = ctx
            .execute_child_workflow("release_line", line)
            .task_queue("network")
            .await?;
        return Ok("cancelled".to_string());
    }

    // 4. The office is online, so the customer starts to pay.
    let _: () = ctx
        .execute_child_workflow("start_billing", office)
        .task_queue("billing")
        .await?;
    Ok("online".to_string())
}
// [end:connect]

// [start:visit]
#[workflow]
async fn send_technician(ctx: WorkflowContext, office: String) -> Result<String> {
    let week = Duration::from_secs(7 * 24 * 60 * 60);
    loop {
        let text = format!("{office}: book a technician");
        let _: () = ctx.execute_task(update_system, text).await?;

        // The technician's app sends "online" or "impossible" after the visit.
        // If nobody went there for a week, book again.
        let answer: Option<String> = ctx.wait_for_event_with_timeout("visited", week).await?;
        if let Some(answer) = answer {
            return Ok(answer);
        }
    }
}
// [end:visit]

#[workflow]
async fn reserve_line(ctx: WorkflowContext, office: String) -> Result<String> {
    let line = format!("line-{office}");
    let _: () = ctx
        .execute_task(update_system, format!("{line}: reserved"))
        .await?;
    Ok(line)
}

#[workflow]
async fn release_line(ctx: WorkflowContext, line: String) -> Result<()> {
    ctx.execute_task(update_system, format!("{line}: released"))
        .await
}

#[workflow]
async fn ship_router(ctx: WorkflowContext, office: String) -> Result<()> {
    ctx.execute_task(update_system, format!("{office}: router sent"))
        .await
}

#[workflow]
async fn take_back_router(ctx: WorkflowContext, office: String) -> Result<()> {
    ctx.execute_task(update_system, format!("{office}: router picked up"))
        .await
}

#[workflow]
async fn start_billing(ctx: WorkflowContext, office: String) -> Result<()> {
    ctx.execute_task(update_system, format!("{office}: billing started"))
        .await
}

// [start:release]
#[derive(Serialize, Deserialize)]
struct Install {
    region: String,
    version: String,
}

#[task(retry = 3)]
async fn install_version(_ctx: TaskContext, install: Install) -> Result<()> {
    // Install the version in this region, and check that it answers.
    if install.version == "broken" && install.region == "asia" {
        return Err(Error::Other("no answer".to_string()));
    }
    println!("{}: installed {}", install.region, install.version);
    Ok(())
}

#[task(retry = 10)]
async fn restore_version(_ctx: TaskContext, region: String) -> Result<()> {
    // Bring back the version that ran in this region before.
    println!("{region}: back on the old version");
    Ok(())
}

#[workflow]
async fn release_version(ctx: WorkflowContext, version: String) -> Result<String> {
    let regions = ["europe", "america", "asia"];

    // 1. Install the version in all regions at the same time.
    let calls = regions.map(|region| {
        let install = Install {
            region: region.to_string(),
            version: version.clone(),
        };
        ctx.execute_task::<_, _, ()>(install_version, install)
    });
    let results = futures::future::join_all(calls).await;

    let mut failed = false;
    for result in results {
        match result {
            Ok(()) => {}
            Err(Error::Workflow(WorkflowError::TaskFailed { .. })) => failed = true,
            Err(other) => return Err(other),
        }
    }
    if !failed {
        return Ok("released".to_string());
    }

    // 2. One region failed, so all of them go back to the old version.
    let calls =
        regions.map(|region| ctx.execute_task::<_, _, ()>(restore_version, region.to_string()));
    futures::future::try_join_all(calls).await?;
    Ok("undone".to_string())
}
// [end:release]
