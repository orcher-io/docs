// One order, four teams: content/guides/use-cases/distributed-systems/index.mdx.
package shop;

import io.orcher.Task;
import io.orcher.TaskCall;
import io.orcher.TaskContext;
import io.orcher.TaskFailedException;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

public class Offices {
    @Task(retry = 10)
    static void updateSystem(TaskContext ctx, String text) {
        // Call the team's own system here. A real team has a task for each call.
        System.out.println(text);
    }

    // [start:connect]
    @Workflow(name = "connect_office")
    static String connectOffice(WorkflowContext ctx, String office) {
        // 1. The network team reserves a line to the building.
        String line =
                ctx.executeChildWorkflow(Offices::reserveLine, office).taskQueue("network").await();

        // 2. The warehouse and the technicians work at the same time, for days.
        var router = ctx.executeChildWorkflow(Offices::shipRouter, office).taskQueue("warehouse");
        var visit =
                ctx.executeChildWorkflow(Offices::sendTechnician, office)
                        .workflowId(office + "-visit")
                        .taskQueue("technicians");
        router.await();
        String answer = visit.await();

        // 3. The line can't be built: give back what the teams did so far.
        if (answer.equals("impossible")) {
            ctx.executeChildWorkflow(Offices::takeBackRouter, office)
                    .taskQueue("warehouse")
                    .await();
            ctx.executeChildWorkflow(Offices::releaseLine, line).taskQueue("network").await();
            return "cancelled";
        }

        // 4. The office is online, so the customer starts to pay.
        ctx.executeChildWorkflow(Offices::startBilling, office).taskQueue("billing").await();
        return "online";
    }

    // [end:connect]

    // [start:visit]
    @Workflow(name = "send_technician")
    static String sendTechnician(WorkflowContext ctx, String office) {
        while (true) {
            ctx.executeTask(Offices::updateSystem, office + ": book a technician").await();

            // The technician's app sends "online" or "impossible" after the visit.
            // If nobody went there for a week, book again.
            var answer = ctx.waitForEventWithTimeout("visited", String.class, Duration.ofDays(7));
            if (answer.isPresent()) return answer.get();
        }
    }

    // [end:visit]

    @Workflow(name = "reserve_line")
    static String reserveLine(WorkflowContext ctx, String office) {
        String line = "line-" + office;
        ctx.executeTask(Offices::updateSystem, line + ": reserved").await();
        return line;
    }

    @Workflow(name = "release_line")
    static void releaseLine(WorkflowContext ctx, String line) {
        ctx.executeTask(Offices::updateSystem, line + ": released").await();
    }

    @Workflow(name = "ship_router")
    static void shipRouter(WorkflowContext ctx, String office) {
        ctx.executeTask(Offices::updateSystem, office + ": router sent").await();
    }

    @Workflow(name = "take_back_router")
    static void takeBackRouter(WorkflowContext ctx, String office) {
        ctx.executeTask(Offices::updateSystem, office + ": router picked up").await();
    }

    @Workflow(name = "start_billing")
    static void startBilling(WorkflowContext ctx, String office) {
        ctx.executeTask(Offices::updateSystem, office + ": billing started").await();
    }

    // [start:release]
    record Install(String region, String version) {}

    @Task(retry = 3)
    static void installVersion(TaskContext ctx, Install install) {
        // Install the version in this region, and check that it answers.
        if (install.version().equals("broken") && install.region().equals("asia")) {
            throw new IllegalStateException("no answer");
        }
        System.out.println(install.region() + ": installed " + install.version());
    }

    @Task(retry = 10)
    static void restoreVersion(TaskContext ctx, String region) {
        // Bring back the version that ran in this region before.
        System.out.println(region + ": back on the old version");
    }

    @Workflow(name = "release_version")
    static String releaseVersion(WorkflowContext ctx, String version) {
        var regions = List.of("europe", "america", "asia");

        // 1. Install the version in all regions at the same time.
        var installing = new ArrayList<TaskCall<Void>>();
        for (String region : regions) {
            installing.add(ctx.executeTask(Offices::installVersion, new Install(region, version)));
        }
        boolean failed = false;
        for (var call : installing) {
            try {
                call.await();
            } catch (TaskFailedException e) {
                failed = true;
            }
        }
        if (!failed) return "released";

        // 2. One region failed, so all of them go back to the old version.
        var restoring = new ArrayList<TaskCall<Void>>();
        for (String region : regions) {
            restoring.add(ctx.executeTask(Offices::restoreVersion, region));
        }
        for (var call : restoring) {
            call.await();
        }
        return "undone";
    }
    // [end:release]
}
