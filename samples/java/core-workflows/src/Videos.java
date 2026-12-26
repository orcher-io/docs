// A long job behind an upload: content/guides/use-cases/background-tasks/index.mdx.
package shop;

import io.orcher.Client;
import io.orcher.StartWorkflowOptions;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;
import java.time.Duration;
import java.util.stream.Stream;

public class Videos {
    record SubtitleOrder(String videoId, String replyTo) {}

    record Publication(String videoId, String subtitles) {}

    @Task(retry = 5)
    static boolean checkVideo(TaskContext ctx, String videoId) {
        // Ask your moderation service. True means that a person must look at it.
        return videoId.contains("odd");
    }

    // [start:convert]
    record Conversion(String videoId, int height) {}

    @Task(retry = 5, timeout = "3h")
    static void convert(TaskContext ctx, Conversion job) {
        // Read the video from your storage, convert it, and save the new file.
        System.out.println(job.videoId() + " converted to " + job.height() + "p");
    }

    // [end:convert]

    @Task(retry = 20)
    static void orderSubtitles(TaskContext ctx, SubtitleOrder order) {
        // Send the order. The service calls your webhook with replyTo when it is done.
        System.out.println("subtitles ordered for " + order.replyTo());
    }

    @Task(retry = 20)
    static void publish(TaskContext ctx, Publication video) {
        // Show the video on your website.
        System.out.println(video.videoId() + " published, subtitles " + video.subtitles());
    }

    @Task(retry = 20)
    static void deleteFiles(TaskContext ctx, String videoId) {
        // Delete the files from your storage, and tell the uploader.
        System.out.println(videoId + " deleted");
    }

    // [start:job]
    @Workflow
    static String publishVideo(WorkflowContext ctx, String videoId) {
        // 1. A model checks the video. If it isn't sure, a person decides.
        boolean unsure = ctx.executeTask(Videos::checkVideo, videoId).await();
        if (unsure) {
            var approved =
                    ctx.waitForEventWithTimeout("review", Boolean.class, Duration.ofDays(2));
            if (!approved.orElse(false)) {
                ctx.executeTask(Videos::deleteFiles, videoId).await();
                return "rejected";
            }
        }

        // 2. Convert to three sizes at the same time. Each can take hours.
        var sizes =
                Stream.of(1080, 720, 480)
                        .map(h -> ctx.executeTask(Videos::convert, new Conversion(videoId, h)))
                        .toList();
        sizes.forEach(size -> size.await());

        // 3. Another company writes the subtitles, and calls you when they are done.
        var order = new SubtitleOrder(videoId, ctx.workflowId());
        ctx.executeTask(Videos::orderSubtitles, order).await();
        var subtitles =
                ctx.waitForEventWithTimeout("subtitles", String.class, Duration.ofDays(1));

        // 4. Publish, without subtitles if they didn't come in a day.
        var video = new Publication(videoId, subtitles.orElse(null));
        ctx.executeTask(Videos::publish, video).await();
        return "published";
    }

    // [end:job]

    // [start:start]
    // Call this when the upload is complete.
    static void videoUploaded(Client client, String videoId) {
        client.startWorkflow(
                Videos::publishVideo,
                videoId,
                StartWorkflowOptions.taskQueue("videos").workflowId("video-" + videoId));
        // Don't wait for the result. Answer the user.
    }
    // [end:start]
}
