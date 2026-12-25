// The sample for content/guides/patterns/saga/index.mdx.
package shop;

import io.orcher.Saga;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;
import java.util.List;

public class Trips {
    // [start:saga]
    @Task(retry = 3)
    static String bookHotel(TaskContext ctx, String tripId) {
        // Book the hotel here, and give the hotel your trip ID.
        return "hotel for " + tripId;
    }

    @Task(retry = 20)
    static void cancelHotel(TaskContext ctx, String tripId) {
        // Cancel by trip ID. If there is no such booking, that's fine.
        System.out.println("hotel cancelled for " + tripId);
    }

    @Task(retry = 3)
    static String bookFlight(TaskContext ctx, String tripId) {
        // Book the flight here.
        if (tripId.equals("full")) {
            throw new IllegalStateException("no seats left");
        }
        return "flight for " + tripId;
    }

    @Task(retry = 20)
    static void cancelFlight(TaskContext ctx, String tripId) {
        System.out.println("flight cancelled for " + tripId);
    }

    @Workflow
    static List<String> bookTrip(WorkflowContext ctx, String tripId) {
        var saga = new Saga();

        // First say how to undo the step, then do it.
        saga.addCompensation(
                "cancel hotel", () -> ctx.executeTask(Trips::cancelHotel, tripId).await());
        String hotel =
                saga.addStep(() -> ctx.executeTask(Trips::bookHotel, tripId).await()).execute();

        // If this fails for good, the flight and then the hotel are cancelled.
        saga.addCompensation(
                "cancel flight", () -> ctx.executeTask(Trips::cancelFlight, tripId).await());
        String flight =
                saga.addStep(() -> ctx.executeTask(Trips::bookFlight, tripId).await()).execute();

        saga.commit();
        return List.of(hotel, flight);
    }
    // [end:saga]
}
