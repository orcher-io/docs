// A customer imports a file: content/guides/learning/data-engineers/etl-pipelines.mdx.
package shop;

import io.orcher.Query;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.TaskFailedException;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;

public class CustomerFiles {
    static final int BATCH = 5_000;

    record Check(int rows, int bad) {}

    @Task(name = "check_file", retry = 3, timeout = "10m")
    static Check checkFile(TaskContext ctx, String file) {
        // Read the whole file once. Write the rows that can't be imported to a
        // second file, with the reason for each, so that the customer can see them.
        return new Check(23_000, file.startsWith("clean") ? 0 : 12);
    }

    // [start:batch]
    record Batch(String file, int first) {}

    @Task(name = "save_rows", retry = 5)
    static void saveRows(TaskContext ctx, Batch batch) {
        if (batch.file().contains("broken") && batch.first() == 10_000) {
            throw new IllegalStateException("the database refuses these rows");
        }
        // In one database transaction:
        // 1. Read the next 5,000 rows of the file, starting at this one.
        // 2. Save the good ones, each with the name of the file and its row number.
        //    Skip a row that is already there (ON CONFLICT DO NOTHING).
        System.out.println(batch.file() + ": saved from row " + batch.first());
    }

    // [end:batch]

    @Task(name = "remove_rows", retry = 10)
    static void removeRows(TaskContext ctx, String file) {
        // Delete every row that was saved with the name of this file.
        System.out.println(file + ": removed all rows");
    }

    @Task(name = "send_mail", retry = 5)
    static void sendMail(TaskContext ctx, String text) {
        System.out.println(text);
    }

    // [start:import]
    record Progress(int done, int total) {}

    interface Queries {
        @Query(name = "progress")
        Progress getProgress(WorkflowContext ctx);
    }

    @Workflow(name = "import_file")
    static String importFile(WorkflowContext ctx, String file) {
        // 1. Check all rows before the first one is saved.
        Check check = ctx.executeTask(CustomerFiles::checkFile, file).await();
        int total = check.rows();
        var done = new AtomicInteger();
        ctx.registerQueryHandler(Queries::getProgress, () -> new Progress(done.get(), total));

        // 2. Some rows are bad. Let the customer decide, for up to a week.
        if (check.bad() > 0) {
            String text = file + ": " + check.bad() + " rows can't be imported. Go on without them?";
            ctx.executeTask(CustomerFiles::sendMail, text).await();
            var answer = ctx.waitForEventWithTimeout("answer", String.class, Duration.ofDays(7));
            if (!answer.orElse("stop").equals("go on")) return "stopped";
        }

        // 3. Save the rows, one batch after the other.
        while (done.get() < total) {
            try {
                ctx.executeTask(CustomerFiles::saveRows, new Batch(file, done.get())).await();
            } catch (TaskFailedException e) {
                // Half an import helps nobody, so take back the other batches.
                ctx.executeTask(CustomerFiles::removeRows, file).await();
                ctx.executeTask(CustomerFiles::sendMail, file + ": nothing was imported")
                        .await();
                return "failed";
            }
            done.set(Math.min(done.get() + BATCH, total));
        }

        // 4. It was the wrong file? The customer has a day to undo it.
        String text = file + ": done. You can undo it for a day.";
        ctx.executeTask(CustomerFiles::sendMail, text).await();
        var undo = ctx.waitForEventWithTimeout("undo", Boolean.class, Duration.ofDays(1));
        if (undo.isEmpty()) return "imported";
        ctx.executeTask(CustomerFiles::removeRows, file).await();
        return "undone";
    }
    // [end:import]
}
