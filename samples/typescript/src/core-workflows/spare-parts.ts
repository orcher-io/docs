// An agent that finds and orders a spare part: content/guides/use-cases/ai-agents.mdx.
import { Duration, task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

type Step =
  | { action: 'look_up'; text: string }
  | { action: 'order'; text: string; cents: number };

async function askYourModel(notes: string[]): Promise<Step> {
  // Stands in for your model. Send it the notes and the list of steps it may choose.
  if (notes.length === 1 || notes[0]?.startsWith('lost')) {
    return { action: 'look_up', text: 'Who has this pump in stock?' };
  }
  if (notes.at(-1)?.startsWith('Refused')) {
    return { action: 'order', text: 'Sund, tomorrow', cents: 90_000 };
  }
  return { action: 'order', text: 'Nord, today', cents: 240_000 };
}

// [start:model]
export const chooseStep = task({
  name: 'choose_step',
  retryPolicy: { maxAttempts: 5 },
  execute: async (ctx: TaskContext, notes: string[]): Promise<Step> => {
    // The model reads all notes and answers with one step.
    const step = await askYourModel(notes);
    console.log(`model: ${step.action} ${step.text}`);
    ctx.recordUsage(1200, 80).cost(0.0048, 'USD');
    return step;
  },
});
// [end:model]

export const lookUp = task({
  name: 'look_up',
  retryPolicy: { maxAttempts: 3 },
  execute: async (_ctx: TaskContext, question: string): Promise<string> => {
    // Search your suppliers here.
    console.log(`looked up: ${question}`);
    return 'Nord has it today for 2,400 euros. Sund has it tomorrow for 900.';
  },
});

type PartOrder = { orderId: string; offer: string };

export const askManager = task({
  name: 'ask_manager',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, order: PartOrder): Promise<void> => {
    // Send a message with two buttons here. They send the event with this order ID.
    console.log(`${order.orderId}: please approve ${order.offer}`);
  },
});

// [start:order]
export const orderPart = task({
  name: 'order_part',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, order: PartOrder): Promise<string> => {
    // Send the order ID along, so that the supplier takes a second try for the same order.
    console.log(`${order.orderId}: ordered from ${order.offer}`);
    return `ordered from ${order.offer}`;
  },
});
// [end:order]

// [start:agent]
export const findPart = workflow({
  name: 'find_part',
  run: async (ctx: WorkflowContext, problem: string): Promise<string> => {
    const notes = [problem];

    for (let number = 1; number <= 30; number++) {
      // 1. The model reads the notes and chooses one step.
      const step = await ctx.executeTask(chooseStep, notes);

      // 2. A question: find the answer, and let the model read it.
      if (step.action === 'look_up') {
        notes.push(await ctx.executeTask(lookUp, step.text));
        continue;
      }

      // 3. An order: over 1,000 euros, a manager must say yes within two hours.
      const order = { orderId: `${ctx.workflowId()}-${number}`, offer: step.text };
      if (step.cents > 100_000) {
        await ctx.executeTask(askManager, order);
        const approved = await ctx.waitForEventWithTimeout<boolean>(
          `approved-${order.orderId}`,
          Duration.fromHours(2),
        );
        if (!approved) {
          notes.push(`Refused by the manager: ${order.offer}`);
          continue;
        }
      }
      return await ctx.executeTask(orderPart, order);
    }

    return 'a person must take over';
  },
});
// [end:agent]
