// A parcel locker station as an actor: content/guides/core/actors/index.mdx.
import { Actor, ActorContext, Client, Operation, task, workflow } from '@orcher/sdk';
import type { TaskContext, WorkflowContext } from '@orcher/sdk';

// [start:define]
const DOORS = 40;
type Doors = Record<string, number>; // Which door each parcel has

@Actor({ name: 'LockerStation' })
export class LockerStation {
  /** Gives the parcel a free door. 0 means that the station is full. */
  @Operation()
  async assign(ctx: ActorContext, parcel: string): Promise<number> {
    const doors = (await ctx.state.get<Doors>('doors')) ?? {};
    if (doors[parcel]) return doors[parcel]; // The courier's phone asked twice

    const taken = new Set(Object.values(doors));
    for (let door = 1; door <= DOORS; door++) {
      if (taken.has(door)) continue;
      await ctx.state.set('doors', { ...doors, [parcel]: door });
      return door;
    }
    return 0;
  }

  @Operation()
  async collect(ctx: ActorContext, parcel: string): Promise<boolean> {
    const doors = (await ctx.state.get<Doors>('doors')) ?? {};
    if (!doors[parcel]) return false;
    delete doors[parcel];
    await ctx.state.set('doors', doors);
    return true;
  }

  @Operation({ mode: 'shared' })
  async free(ctx: ActorContext): Promise<number> {
    const doors = (await ctx.state.get<Doors>('doors')) ?? {};
    return DOORS - Object.keys(doors).length;
  }
}
// [end:define]

// [start:call]
export async function deliver(client: Client, parcel: string): Promise<number> {
  const station = client.actor(LockerStation, 'oslo-central-17');
  return station.assign(parcel);
}
// [end:call]

// [start:state]
@Actor({ name: 'LockerRepairs' })
export class LockerRepairs {
  @Operation()
  async report(ctx: ActorContext, fault: { door: number; problem: string }): Promise<void> {
    await ctx.state.set(`door:${fault.door}`, fault.problem);
  }

  @Operation()
  async repaired(ctx: ActorContext, door: number): Promise<boolean> {
    return ctx.state.delete(`door:${door}`); // false if there was no report
  }

  @Operation({ mode: 'shared' })
  async open(ctx: ActorContext): Promise<string[]> {
    return ctx.state.listKeys('door:');
  }
}
// [end:state]

// [start:workflow]
export const assignDoor = task({
  name: 'assign_door',
  execute: async (_ctx: TaskContext, parcel: string): Promise<number> => {
    const client = new Client({ serverUrl: 'http://localhost:50051', namespace: 'default' });
    await client.connect();
    try {
      return await client.actor(LockerStation, 'oslo-central-17').assign(parcel);
    } finally {
      client.close();
    }
  },
});

export const deliverParcel = workflow({
  name: 'deliver_parcel',
  run: async (ctx: WorkflowContext, parcel: string): Promise<string> => {
    const door = await ctx.executeTask(assignDoor, parcel);
    return door === 0 ? 'take it to another station' : `door ${door}`;
  },
});
// [end:workflow]
