// One order, four teams: content/guides/use-cases/distributed-systems/index.mdx.
import { Duration, task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

export const updateSystem = task({
  name: 'update_system',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, text: string): Promise<void> => {
    // Call the team's own system here. A real team has a task for each call.
    console.log(text);
  },
});

// [start:connect]
export const connectOffice = workflow({
  name: 'connect_office',
  run: async (ctx: WorkflowContext, office: string): Promise<string> => {
    // 1. The network team reserves a line to the building.
    const line = await ctx.executeChildWorkflow<string>('reserve_line', office, {
      taskQueue: 'network',
    });

    // 2. The warehouse and the technicians work at the same time, for days.
    const router = await ctx.startChildWorkflow<void>('ship_router', office, {
      taskQueue: 'warehouse',
    });
    const visit = await ctx.startChildWorkflow<string>('send_technician', office, {
      workflowId: `${office}-visit`,
      taskQueue: 'technicians',
    });
    await router.result();
    const answer = await visit.result();

    // 3. The line can't be built: give back what the teams did so far.
    if (answer === 'impossible') {
      await ctx.executeChildWorkflow('take_back_router', office, { taskQueue: 'warehouse' });
      await ctx.executeChildWorkflow('release_line', line, { taskQueue: 'network' });
      return 'cancelled';
    }

    // 4. The office is online, so the customer starts to pay.
    await ctx.executeChildWorkflow('start_billing', office, { taskQueue: 'billing' });
    return 'online';
  },
});
// [end:connect]

// [start:visit]
export const sendTechnician = workflow({
  name: 'send_technician',
  run: async (ctx: WorkflowContext, office: string): Promise<string> => {
    while (true) {
      await ctx.executeTask(updateSystem, `${office}: book a technician`);

      // The technician's app sends "online" or "impossible" after the visit.
      // If nobody went there for a week, book again.
      const week = Duration.fromHours(7 * 24);
      const answer = await ctx.waitForEventWithTimeout<string>('visited', week);
      if (answer !== null) return answer;
    }
  },
});
// [end:visit]

export const reserveLine = workflow({
  name: 'reserve_line',
  run: async (ctx: WorkflowContext, office: string): Promise<string> => {
    const line = `line-${office}`;
    await ctx.executeTask(updateSystem, `${line}: reserved`);
    return line;
  },
});

export const releaseLine = workflow({
  name: 'release_line',
  run: async (ctx: WorkflowContext, line: string): Promise<void> => {
    await ctx.executeTask(updateSystem, `${line}: released`);
  },
});

export const shipRouter = workflow({
  name: 'ship_router',
  run: async (ctx: WorkflowContext, office: string): Promise<void> => {
    await ctx.executeTask(updateSystem, `${office}: router sent`);
  },
});

export const takeBackRouter = workflow({
  name: 'take_back_router',
  run: async (ctx: WorkflowContext, office: string): Promise<void> => {
    await ctx.executeTask(updateSystem, `${office}: router picked up`);
  },
});

export const startBilling = workflow({
  name: 'start_billing',
  run: async (ctx: WorkflowContext, office: string): Promise<void> => {
    await ctx.executeTask(updateSystem, `${office}: billing started`);
  },
});
