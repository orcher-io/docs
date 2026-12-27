//! A parcel locker station as an actor: content/guides/core/actors/index.mdx.

// [start:define]
use orcher_sdk::prelude::*;
use std::collections::HashMap;

const DOORS: u32 = 40;

/// Which door each parcel has.
type Doors = HashMap<String, u32>;

#[actor(name = "LockerStation")]
pub struct LockerStation;

#[operations]
impl LockerStation {
    /// Gives the parcel a free door. 0 means that the station is full.
    #[operation(exclusive)]
    pub async fn assign(ctx: ActorContext, parcel: String) -> Result<u32> {
        let mut doors: Doors = ctx.state().get("doors").await?.unwrap_or_default();
        if let Some(door) = doors.get(&parcel) {
            return Ok(*door); // The courier's phone asked twice
        }
        let free = (1..=DOORS).find(|door| !doors.values().any(|taken| taken == door));
        let Some(door) = free else {
            return Ok(0);
        };
        doors.insert(parcel, door);
        ctx.state().set("doors", &doors).await?;
        Ok(door)
    }

    #[operation(exclusive)]
    pub async fn collect(ctx: ActorContext, parcel: String) -> Result<bool> {
        let mut doors: Doors = ctx.state().get("doors").await?.unwrap_or_default();
        if doors.remove(&parcel).is_none() {
            return Ok(false);
        }
        ctx.state().set("doors", &doors).await?;
        Ok(true)
    }

    #[operation(shared)]
    pub async fn free(ctx: SharedActorContext) -> Result<u32> {
        let doors: Doors = ctx.state().get("doors").await?.unwrap_or_default();
        Ok(DOORS - doors.len() as u32)
    }
}
// [end:define]

// [start:call]
pub async fn deliver(client: &Client, parcel: &str) -> Result<u32> {
    let station = client.actor::<LockerStation>("oslo-central-17");
    station.assign(parcel.to_string()).await
}
// [end:call]

// [start:state]
#[derive(Clone, Serialize, Deserialize)]
pub struct Fault {
    pub door: u32,
    pub problem: String,
}

#[actor(name = "LockerRepairs")]
pub struct LockerRepairs;

#[operations]
impl LockerRepairs {
    #[operation(exclusive)]
    pub async fn report(ctx: ActorContext, fault: Fault) -> Result<()> {
        let key = format!("door:{}", fault.door);
        ctx.state().set(&key, &fault.problem).await
    }

    /// Returns false if there was no report.
    #[operation(exclusive)]
    pub async fn repaired(ctx: ActorContext, door: u32) -> Result<bool> {
        ctx.state().delete(&format!("door:{door}")).await
    }

    #[operation(shared)]
    pub async fn open(ctx: SharedActorContext) -> Result<Vec<String>> {
        ctx.state().list(Some("door:")).await
    }
}
// [end:state]

// [start:workflow]
#[task]
async fn assign_door(_ctx: TaskContext, parcel: String) -> Result<u32> {
    let client = Client::connect("http://localhost:50051").await?;
    let station = client.actor::<LockerStation>("oslo-central-17");
    station.assign(parcel).await
}

#[workflow]
async fn deliver_parcel(ctx: WorkflowContext, parcel: String) -> Result<String> {
    let door: u32 = ctx.execute_task(assign_door, parcel).await?;
    if door == 0 {
        return Ok("take it to another station".to_string());
    }
    Ok(format!("door {door}"))
}
// [end:workflow]
