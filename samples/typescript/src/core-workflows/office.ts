// One order, four teams: content/guides/use-cases/distributed-systems/index.mdx.
import {
  Duration,
  ExecutionErrorCode,
  WorkflowError,
  task,
  workflow,
  type TaskContext,
  type WorkflowContext,
} from '@orcher/sdk';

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

// [start:release]
export const installVersion = task({
  name: 'install_version',
  retryPolicy: { maxAttempts: 3 },
  execute: async (
    _ctx: TaskContext,
    install: { region: string; version: string }
  ): Promise<void> => {
    // Install the version in this region, and check that it answers.
    if (install.version === 'broken' && install.region === 'asia') {
      throw new Error('no answer');
    }
    console.log(`${install.region}: installed ${install.version}`);
  },
});

export const restoreVersion = task({
  name: 'restore_version',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, region: string): Promise<void> => {
    // Bring back the version that ran in this region before.
    console.log(`${region}: back on the old version`);
  },
});

export const releaseVersion = workflow({
  name: 'release_version',
  run: async (ctx: WorkflowContext, version: string): Promise<string> => {
    const regions = ['europe', 'america', 'asia'];

    // 1. Install the version in all regions at the same time.
    const install = async (region: string): Promise<boolean> => {
      try {
        await ctx.executeTask(installVersion, { region, version });
        return true;
      } catch (err) {
        if (err instanceof WorkflowError && err.code === ExecutionErrorCode.TASK_EXECUTION_FAILED) {
          return false;
        }
        throw err;
      }
    };
    const installed = await Promise.all(regions.map(install));
    if (installed.every((ok) => ok)) return 'released';

    // 2. One region failed, so all of them go back to the old version.
    await Promise.all(regions.map((region) => ctx.executeTask(restoreVersion, region)));
    return 'undone';
  },
});
// [end:release]
