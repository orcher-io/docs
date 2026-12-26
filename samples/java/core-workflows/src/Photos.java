// Work after the response: content/guides/use-cases/background-tasks/index.mdx.
package shop;

import io.orcher.Client;
import io.orcher.StartWorkflowOptions;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.Workflow;
import io.orcher.WorkflowContext;

public class Photos {
    // [start:job]
    @Task(retry = 5)
    static String makeThumbnail(TaskContext ctx, String photoId) {
        // Read the photo from your storage, and save a small copy next to it.
        return photoId + "-small.jpg";
    }

    @Task(retry = 5)
    static void showPhoto(TaskContext ctx, String thumbnail) {
        // Mark the photo as ready in your database.
        System.out.println(thumbnail + " is ready");
    }

    @Workflow
    static void processPhoto(WorkflowContext ctx, String photoId) {
        String thumbnail = ctx.executeTask(Photos::makeThumbnail, photoId).await();
        ctx.executeTask(Photos::showPhoto, thumbnail).await();
    }

    // [end:job]

    // [start:start]
    // Call this from the handler of your upload request.
    static void photoUploaded(Client client, String photoId) {
        client.startWorkflow(
                Photos::processPhoto,
                photoId,
                StartWorkflowOptions.taskQueue("photos").workflowId("photo-" + photoId));
        // Don't wait for the result. Answer the user.
    }
    // [end:start]
}
