// Replays exported runs against the current code.
// Export them first: orcher workflow export --type order --out histories
// [start:replay]
import { it } from 'node:test';
import { replayHistories } from '@orcher/sdk/testing';
import { orderWorkflow } from './order';

it('open runs still replay', async () => {
  const report = await replayHistories('histories', { workflows: { order: orderWorkflow } });
  report.assertReplays();
});
// [end:replay]
