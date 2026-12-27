// A storm closes an airport: content/guides/patterns/parent-child/index.mdx.
package shop;

import io.orcher.ChildWorkflowFailedException;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

public class Flights {
    @Task(retry = 10)
    static List<String> listBookings(TaskContext ctx, String flight) {
        // Read them from your booking system.
        return Stream.of("maria", "daniel", "sofia", "no-phone").map(n -> flight + "-" + n).toList();
    }

    @Task(retry = 10)
    static String findPlane(TaskContext ctx, String flight) {
        // Ask the planning system for a plane with enough seats.
        return flight + "B tomorrow at 08:00";
    }

    record Text(String booking, String text) {}

    @Task(retry = 3)
    static void sendText(TaskContext ctx, Text message) {
        if (message.booking().endsWith("no-phone")) {
            throw new IllegalStateException("this booking has no phone number");
        }
        System.out.println(message.booking() + ": " + message.text());
    }

    record Seat(String booking, String flight) {}

    @Task(retry = 10)
    static void bookSeat(TaskContext ctx, Seat seat) {
        System.out.println(seat.booking() + ": has a seat on " + seat.flight());
    }

    @Task(retry = 10)
    static void payBack(TaskContext ctx, String booking) {
        // Send the booking along, so that the bank pays only once.
        System.out.println(booking + ": has the money back");
    }

    // [start:passenger]
    @Workflow(name = "help_passenger")
    static String helpPassenger(WorkflowContext ctx, String booking) {
        String text = "Your flight is cancelled. We are looking for another one.";
        ctx.executeTask(Flights::sendText, new Text(booking, text)).await();

        // The parent sends this event as soon as it has found another plane.
        String flight = ctx.waitForEvent("new_flight", String.class);
        text = "You can take " + flight + ". Is that fine, or do you want your money back?";
        ctx.executeTask(Flights::sendText, new Text(booking, text)).await();

        // The answer comes from the airline's app. No answer means yes.
        String answer =
                ctx.waitForEventWithTimeout("answer", String.class, Duration.ofHours(3))
                        .orElse("yes");

        if (answer.equals("refund")) {
            ctx.executeTask(Flights::payBack, booking).await();
            return "refunded";
        }
        ctx.executeTask(Flights::bookSeat, new Seat(booking, flight)).await();
        return "flying";
    }

    // [end:passenger]

    // [start:flight]
    /** {@code help} lists the bookings and flights that a person has to look at. */
    record Report(int flying, int refunded, List<String> help) {}

    @Workflow(name = "cancel_flight")
    static Report cancelFlight(WorkflowContext ctx, String flight) {
        // 1. Start a child for each booking. This doesn't wait for them to finish.
        var bookings = ctx.executeTask(Flights::listBookings, flight).await();
        var children =
                bookings.stream()
                        .map(
                                booking ->
                                        ctx.startChildWorkflow(Flights::helpPassenger, booking)
                                                .workflowId(booking)
                                                .handle())
                        .toList();

        // 2. Find another plane, and tell all the children about it.
        String newFlight = ctx.executeTask(Flights::findPlane, flight).await();
        for (var child : children) {
            child.sendEvent("new_flight", newFlight);
        }

        // 3. Wait for each child. One that failed doesn't stop the others.
        int flying = 0;
        int refunded = 0;
        var help = new ArrayList<String>();
        for (int i = 0; i < children.size(); i++) {
            try {
                if (children.get(i).result().equals("flying")) flying++;
                else refunded++;
            } catch (ChildWorkflowFailedException e) {
                help.add(bookings.get(i));
            }
        }
        return new Report(flying, refunded, help);
    }

    // [end:flight]

    // [start:airport]
    @Workflow(name = "close_airport")
    static Report closeAirport(WorkflowContext ctx, List<String> flights) {
        // Start a child for each flight. Each of them starts its own children.
        var children =
                flights.stream()
                        .map(
                                flight ->
                                        ctx.executeChildWorkflow(Flights::cancelFlight, flight)
                                                .workflowId("cancel-" + flight))
                        .toList();

        // Add up the reports of all the flights.
        int flying = 0;
        int refunded = 0;
        var help = new ArrayList<String>();
        for (int i = 0; i < children.size(); i++) {
            try {
                var report = children.get(i).await();
                flying += report.flying();
                refunded += report.refunded();
                help.addAll(report.help());
            } catch (ChildWorkflowFailedException e) {
                help.add(flights.get(i));
            }
        }
        return new Report(flying, refunded, help);
    }
    // [end:airport]
}
