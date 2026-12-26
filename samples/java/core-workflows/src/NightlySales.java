// Loading data every night: content/guides/use-cases/data-processing/index.mdx.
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

public class NightlySales {
    record Night(String day, List<String> shops) {}

    record ShopFile(String day, String shop) {}

    @Task(retry = 10)
    static Night listShops(TaskContext ctx, String day) {
        // The schedule always says "yesterday". Look up which date that is, and
        // read from your database which shops were open.
        String date = day.equals("yesterday") ? "2026-12-25" : day;
        return new Night(date, List.of("oslo", "bergen", "paris", "lagos"));
    }

    // [start:load]
    @Task(retry = 5)
    static void loadShop(TaskContext ctx, ShopFile file) {
        if (file.shop().equals("lagos")) {
            throw new IllegalStateException("the file has no prices");
        }
        // In one database transaction:
        // 1. Delete the rows of this shop and day from the draft table.
        // 2. Copy the rows of the file into the draft table.
        // 3. Put rows that make no sense, such as a price below zero, into a
        //    table of their own, so that someone can look at them.
        System.out.println(file.day() + " " + file.shop() + ": loaded");
    }

    // [end:load]

    @Task(retry = 10)
    static void tellDataTeam(TaskContext ctx, String text) {
        // Send a message to the people who can repair a file.
        System.out.println(text);
    }

    @Task(retry = 10)
    static void publishDay(TaskContext ctx, String day) {
        // Copy the day from the draft table to the table that the buyers see.
        // Replace what is there for this day, in one database transaction.
        System.out.println(day + ": published");
    }

    @Task(retry = 10)
    static void tellBuyers(TaskContext ctx, String text) {
        // Send an email to the buyers.
        System.out.println(text);
    }

    // [start:nightly]
    @Workflow(name = "nightly_sales")
    static List<String> nightlySales(WorkflowContext ctx, String input) {
        Night night = ctx.executeTask(NightlySales::listShops, input).await();
        String day = night.day();

        // 1. Load the files of all shops at the same time.
        List<String> missing = loadShops(ctx, day, night.shops());

        // 2. Some files are broken. Give the data team two hours to repair them,
        //    and then load only those again.
        if (!missing.isEmpty()) {
            String text = day + ": please repair the files of " + missing;
            ctx.executeTask(NightlySales::tellDataTeam, text).await();
            ctx.waitForEventWithTimeout("repaired", String.class, Duration.ofHours(2));
            missing = loadShops(ctx, day, missing);
        }

        // 3. Only now do the buyers see the new day, all shops at once.
        ctx.executeTask(NightlySales::publishDay, day).await();
        String text = day + ": the sales are ready, missing shops: " + missing;
        ctx.executeTask(NightlySales::tellBuyers, text).await();
        return missing;
    }

    /** Loads the files of these shops, and returns the shops that failed. */
    static List<String> loadShops(WorkflowContext ctx, String day, List<String> shops) {
        var loading = new ArrayList<TaskCall<Void>>();
        for (String shop : shops) {
            loading.add(ctx.executeTask(NightlySales::loadShop, new ShopFile(day, shop)));
        }

        var failed = new ArrayList<String>();
        for (int i = 0; i < loading.size(); i++) {
            try {
                loading.get(i).await();
            } catch (TaskFailedException e) {
                failed.add(shops.get(i));
            }
        }
        return failed;
    }
    // [end:nightly]
}
