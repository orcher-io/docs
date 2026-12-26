// A parcel locker station as an actor: content/guides/core/actors/index.mdx.
package shop;

import io.orcher.Actor;
import io.orcher.ActorContext;
import io.orcher.Client;
import io.orcher.Operation;
import io.orcher.SharedActorContext;
import io.orcher.TypeOf;

import java.util.HashMap;
import java.util.Map;

public class Lockers {
    // [start:define]
    @Actor(name = "LockerStation")
    static class LockerStation {
        private static final int DOORS = 40;
        /** Which door each parcel has. */
        private static final TypeOf<Map<String, Integer>> BY_PARCEL = new TypeOf<>() {};

        /** Gives the parcel a free door. 0 means that the station is full. */
        @Operation
        int assign(ActorContext ctx, String parcel) {
            var doors = new HashMap<>(ctx.state().get("doors", BY_PARCEL).orElse(Map.of()));
            if (doors.containsKey(parcel)) {
                return doors.get(parcel); // The courier's phone asked twice
            }
            for (int door = 1; door <= DOORS; door++) {
                if (!doors.containsValue(door)) {
                    doors.put(parcel, door);
                    ctx.state().set("doors", doors);
                    return door;
                }
            }
            return 0;
        }

        @Operation
        boolean collect(ActorContext ctx, String parcel) {
            var doors = new HashMap<>(ctx.state().get("doors", BY_PARCEL).orElse(Map.of()));
            if (doors.remove(parcel) == null) {
                return false;
            }
            ctx.state().set("doors", doors);
            return true;
        }

        @Operation(mode = Operation.Mode.SHARED)
        int free(SharedActorContext ctx) {
            return DOORS - ctx.state().get("doors", BY_PARCEL).orElse(Map.of()).size();
        }
    }

    // [end:define]

    // [start:call]
    static int deliver(Client client, String parcel) {
        return client.actor(LockerStation.class, "oslo-central-17")
                .invoke(LockerStation::assign, parcel);
    }
    // [end:call]
}
