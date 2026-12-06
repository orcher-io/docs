// A long agent loop with bounded history and a progress query:
// content/guides/use-cases/ai-agents.mdx.
import {
  Task, Tasks, Workflow, createTaskRefs,
  type TaskContext, type WorkflowContext,
} from '@orcher/sdk';

type Step =
  | { done: true; answer: string }
  | { done: false; tool: string; query: string };

@Tasks()
export class ResearchTasks {
  @Task({ retryPolicy: { maxAttempts: 5 } })
  async nextStep(_ctx: TaskContext, input: { goal: string; notes: string[] }): Promise<Step> {
    // Ask your model for the next tool call, or for the final answer.
    if (input.notes.length >= 2) {
      return { done: true, answer: `answer to ${input.goal}` };
    }
    return { done: false, tool: 'search', query: `${input.goal} (${input.notes.length})` };
  }

  @Task({ retryPolicy: { maxAttempts: 3 } })
  async runTool(_ctx: TaskContext, call: { tool: string; query: string }): Promise<string> {
    // Run the tool here: a search, a database query, an API call.
    return `${call.tool} results for ${call.query}`;
  }

  @Task({ retryPolicy: { maxAttempts: 5 } })
  async summarize(_ctx: TaskContext, input: { goal: string; notes: string[] }): Promise<string> {
    // Ask your model to condense the notes into what the next steps need.
    return `${input.notes.length} notes on ${input.goal}`;
  }
}

export const research = createTaskRefs(ResearchTasks);

// [start:loop]
// Steps in one run before it starts over with a summary.
const STEPS_PER_RUN = 50;

interface ResearchInput {
  goal: string;
  summary?: string;
  steps?: number;
}

@Workflow({ name: 'research' })
export class Research {
  async run(ctx: WorkflowContext, input: ResearchInput): Promise<string | undefined> {
    const { goal } = input;
    let steps = input.steps ?? 0;
    // A restarted run starts from the summary instead of every earlier note.
    const notes = input.summary ? [input.summary] : [];

    // Clients read this with handle.query('progress').
    ctx.registerQueryHandler('progress', () => ({ steps }));

    for (let i = 0; i < STEPS_PER_RUN; i++) {
      const step = await ctx.executeTask(research.nextStep, { goal, notes });
      if (step.done) {
        return step.answer;
      }
      const call = { tool: step.tool, query: step.query };
      notes.push(await ctx.executeTask(research.runTool, call));
      steps += 1;
    }

    // Carry on in a new run of the same workflow id, with an empty history.
    const summary = await ctx.executeTask(research.summarize, { goal, notes });
    ctx.restartFresh({ goal, summary, steps });
    return undefined;
  }
}
// [end:loop]
