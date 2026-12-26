// Work after the response: content/guides/use-cases/background-tasks/index.mdx.
// [start:job]
import { task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

export const makeThumbnail = task({
  name: 'make_thumbnail',
  retryPolicy: { maxAttempts: 5 },
  execute: async (_ctx: TaskContext, photoId: string): Promise<string> => {
    // Read the photo from your storage, and save a small copy next to it.
    return `${photoId}-small.jpg`;
  },
});

export const showPhoto = task({
  name: 'show_photo',
  retryPolicy: { maxAttempts: 5 },
  execute: async (_ctx: TaskContext, thumbnail: string): Promise<void> => {
    // Mark the photo as ready in your database.
    console.log(`${thumbnail} is ready`);
  },
});

export const processPhoto = workflow({
  name: 'process_photo',
  run: async (ctx: WorkflowContext, photoId: string): Promise<void> => {
    const thumbnail = await ctx.executeTask(makeThumbnail, photoId);
    await ctx.executeTask(showPhoto, thumbnail);
  },
});
// [end:job]

// [start:start]
import { type Client } from '@orcher/sdk';

// Call this from the handler of your upload request.
export async function photoUploaded(client: Client, photoId: string): Promise<void> {
  await client.startWorkflow({
    workflowType: 'process_photo',
    workflowId: `photo-${photoId}`,
    taskQueue: 'photos',
    args: [photoId],
  });
  // Don't wait for the result. Answer the user.
}
// [end:start]
