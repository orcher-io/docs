// An agent with model calls in tasks and a human approval:
// content/guides/use-cases/ai-agents.mdx.
import {
  Duration, Task, Tasks, Workflow, createTaskRefs,
  type TaskContext, type WorkflowContext,
} from '@orcher/sdk';

async function callModel(prompt: string): Promise<string> {
  // Send the prompt to your model provider here and return its answer.
  return `A reply to: ${prompt}`;
}

// [start:agent]
@Tasks()
export class AgentTasks {
  // A failed call is retried: up to five attempts in all, a second before the
  // first retry and twice as long before each one after.
  @Task({
    retryPolicy: { maxAttempts: 5, initialInterval: 1000, backoffCoefficient: 2 },
  })
  async draftReply(_ctx: TaskContext, ticketId: string): Promise<string> {
    return callModel(`draft a reply to ${ticketId}`);
  }

  // A tool with a side effect.
  @Task({ retryPolicy: { maxAttempts: 3 } })
  async sendReply(
    _ctx: TaskContext,
    email: { ticketId: string; reply: string },
  ): Promise<string> {
    // Send the email here.
    return `sent the reply to ${email.ticketId}`;
  }
}

export const agentTasks = createTaskRefs(AgentTasks);

@Workflow({ name: 'support-agent' })
export class SupportAgent {
  async run(ctx: WorkflowContext, ticketId: string): Promise<string> {
    const draft = await ctx.executeTask(agentTasks.draftReply, ticketId);

    // Wait for a person to approve the draft. The engine keeps the wait and its
    // deadline, so no worker has to stay up for it.
    const reviewer = await ctx.waitForEventWithTimeout<string>(
      'approve',
      Duration.fromHours(24),
    );
    if (reviewer === null) {
      return `no approval for ${ticketId}; the reply was not sent`;
    }

    const email = { ticketId, reply: draft };
    const sent = await ctx.executeTask(agentTasks.sendReply, email);
    return `${sent}, approved by ${reviewer}`;
  }
}
// [end:agent]
