// The first task a reader writes, and the workflow that runs it.
// [start:define]
import { task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

export interface User {
  userId: string;
  email: string;
}

export const sendWelcome = task({
  name: 'send_welcome',
  timeout: 30_000, // milliseconds
  retryPolicy: { maxAttempts: 5 },
  execute: async (ctx: TaskContext, user: User): Promise<string> => {
    if (!user.email.includes('@')) {
      // Trying again can't fix this, so the task fails at once.
      throw Object.assign(new Error('not an email address'), { nonRetryable: true });
    }

    // The same on every attempt, so the provider can ignore a repeat.
    const key = `${ctx.workflowId()}:${ctx.taskId()}`;

    // Call your email provider here, and pass it the key.
    console.log(`welcome sent to ${user.email} (${key})`);
    return `msg_${user.userId}`;
  },
});
// [end:define]

// [start:call]
export const signUp = workflow({
  name: 'sign_up',
  run: async (ctx: WorkflowContext, user: User): Promise<string> => {
    const messageId = await ctx.executeTask(sendWelcome, user);
    return messageId;
  },
});
// [end:call]
