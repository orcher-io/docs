// A parcel locker station as an actor: content/guides/core/actors/index.mdx.
package shop;

import io.orcher.Actor;
import io.orcher.ActorContext;
import io.orcher.Client;
import io.orcher.Operation;
import io.orcher.SharedActorContext;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.TypeOf;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

import java.util.HashMap;
import java.util.List;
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

    // [start:state]
    record Fault(int door, String problem) {}

    @Actor(name = "LockerRepairs")
    static class LockerRepairs {
        @Operation
        void report(ActorContext ctx, Fault fault) {
            ctx.state().set("door:" + fault.door(), fault.problem());
        }

        /** Returns false if there was no report. */
        @Operation
        boolean repaired(ActorContext ctx, int door) {
            return ctx.state().delete("door:" + door);
        }

        @Operation(mode = Operation.Mode.SHARED)
        List<String> open(SharedActorContext ctx) {
            return ctx.state().list("door:");
        }
    }

    // [end:state]

    // [start:workflow]
    record Stations(Client client) {
        @Task
        int assignDoor(TaskContext ctx, String parcel) {
            return client.actor(LockerStation.class, "oslo-central-17")
                    .invoke(LockerStation::assign, parcel);
        }
    }

    @Workflow(name = "deliver_parcel")
    static String deliverParcel(WorkflowContext ctx, String parcel) {
        int door = ctx.executeTask(Stations::assignDoor, parcel).await();
        return door == 0 ? "take it to another station" : "door " + door;
    }
    // [end:workflow]
}
