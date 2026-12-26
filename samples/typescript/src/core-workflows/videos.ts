// A long job behind an upload: content/guides/use-cases/background-tasks/index.mdx.
import {
  Duration,
  task,
  workflow,
  type Client,
  type TaskContext,
  type WorkflowContext,
} from '@orcher/sdk';

export const checkVideo = task({
  name: 'check_video',
  retryPolicy: { maxAttempts: 5 },
  execute: async (_ctx: TaskContext, videoId: string): Promise<boolean> => {
    // Ask your moderation service. True means that a person must look at it.
    return videoId.includes('odd');
  },
});

// [start:convert]
export const convert = task({
  name: 'convert',
  retryPolicy: { maxAttempts: 5 },
  timeout: 3 * 60 * 60 * 1000, // 3 hours
  execute: async (_ctx: TaskContext, job: { videoId: string; height: number }): Promise<void> => {
    // Read the video from your storage, convert it, and save the new file.
    console.log(`${job.videoId} converted to ${job.height}p`);
  },
});
// [end:convert]

export const orderSubtitles = task({
  name: 'order_subtitles',
  retryPolicy: { maxAttempts: 20 },
  execute: async (_ctx: TaskContext, order: { videoId: string; replyTo: string }): Promise<void> => {
    // Send the order. The service calls your webhook with `replyTo` when it is done.
    console.log(`subtitles ordered for ${order.replyTo}`);
  },
});

export const publish = task({
  name: 'publish',
  retryPolicy: { maxAttempts: 20 },
  execute: async (
    _ctx: TaskContext,
    video: { videoId: string; subtitles: string | null },
  ): Promise<void> => {
    // Show the video on your website.
    console.log(`${video.videoId} published, subtitles ${video.subtitles}`);
  },
});

export const deleteFiles = task({
  name: 'delete_files',
  retryPolicy: { maxAttempts: 20 },
  execute: async (_ctx: TaskContext, videoId: string): Promise<void> => {
    // Delete the files from your storage, and tell the uploader.
    console.log(`${videoId} deleted`);
  },
});

// [start:job]
export const publishVideo = workflow({
  name: 'publish_video',
  run: async (ctx: WorkflowContext, videoId: string): Promise<string> => {
    // 1. A model checks the video. If it isn't sure, a person decides.
    const unsure = await ctx.executeTask(checkVideo, videoId);
    if (unsure) {
      const approved = await ctx.waitForEventWithTimeout<boolean>('review', Duration.fromHours(48));
      if (approved !== true) {
        await ctx.executeTask(deleteFiles, videoId);
        return 'rejected';
      }
    }

    // 2. Convert to three sizes at the same time. Each can take hours.
    await Promise.all(
      [1080, 720, 480].map((height) => ctx.executeTask(convert, { videoId, height })),
    );

    // 3. Another company writes the subtitles, and calls you when they are done.
    await ctx.executeTask(orderSubtitles, { videoId, replyTo: ctx.workflowId() });
    const subtitles = await ctx.waitForEventWithTimeout<string>(
      'subtitles',
      Duration.fromHours(24),
    );

    // 4. Publish, without subtitles if they didn't come in a day.
    await ctx.executeTask(publish, { videoId, subtitles });
    return 'published';
  },
});
// [end:job]

// [start:start]
// Call this when the upload is complete.
export async function videoUploaded(client: Client, videoId: string): Promise<void> {
  await client.startWorkflow({
    workflowType: 'publish_video',
    workflowId: `video-${videoId}`,
    taskQueue: 'videos',
    args: [videoId],
  });
  // Don't wait for the result. Answer the user.
}
// [end:start]
