// Streams and model usage.
// [start:write]
import { task, type TaskContext } from '@orcher/sdk';

export const writeAnswer = task({
  name: 'write_answer',
  execute: async (ctx: TaskContext, prompt: string): Promise<string> => {
    let answer = '';
    for await (const token of generate(prompt)) {
      await ctx.stream('tokens').write(token);
      answer += token;
    }

    // Take these numbers from the provider's reply.
    ctx.recordUsage(120, 40).finishReason('stop').cost(0.0041, 'USD');
    return answer;
  },
});
// [end:write]

/** Stands for a call to a model. */
async function* generate(prompt: string): AsyncGenerator<string> {
  yield* ['You', ' asked: ', prompt];
}

// [start:read]
import type { WorkflowHandle } from '@orcher/sdk';

export async function showAnswer(handle: WorkflowHandle<string>): Promise<void> {
  let attempt = 1;
  for await (const chunk of handle.stream('tokens')) {
    if (chunk.attempt !== attempt) {
      attempt = chunk.attempt;
      console.log('\n(starting again)');
    }
    process.stdout.write(String(chunk.value));
  }
}
// [end:read]

// [start:resume]
export async function readOn(handle: WorkflowHandle<string>, offset: number): Promise<number> {
  const reader = handle.stream('tokens', { offset });
  for (const chunk of await reader.read()) {
    process.stdout.write(String(chunk.value));
  }
  return reader.nextOffset;
}
// [end:resume]
