// Rate limits that tasks share.
// [start:call]
import { workflow, type WorkflowContext } from '@orcher/sdk';

export const answer = workflow({
  name: 'answer',
  run: async (ctx: WorkflowContext, question: string): Promise<string> => {
    // About 4 characters are one token, and the reply takes up to 500.
    const expected = Math.ceil(question.length / 4) + 500;
    return ctx.executeTask(askModel, question).rateLimit('openai', expected);
  },
});
// [end:call]

interface Reply {
  status: number;
  retryAfter: number;
  text: string;
  totalTokens: number;
}

async function callProvider(prompt: string): Promise<Reply> {
  return { status: 200, retryAfter: 0, text: `You asked: ${prompt}`, totalTokens: 120 };
}

// [start:task]
import { RateLimitedError, task, type TaskContext } from '@orcher/sdk';

export const askModel = task({
  name: 'ask_model',
  execute: async (ctx: TaskContext, prompt: string): Promise<string> => {
    const reply = await callProvider(prompt);
    if (reply.status === 429) {
      throw new RateLimitedError(reply.retryAfter * 1000, 'the provider is busy');
    }

    ctx.recordRateLimitUse(reply.totalTokens);
    return reply.text;
  },
});
// [end:task]
