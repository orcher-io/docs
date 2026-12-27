// A parcel locker station as an actor: content/guides/core/actors/index.mdx.
import { Actor, ActorContext, Client, Operation } from '@orcher/sdk';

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
