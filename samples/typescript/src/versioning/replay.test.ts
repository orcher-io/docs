// Replays open runs against the workflow code: content/guides/core/journaling/versioning.mdx.
// Run with Node's built-in test runner.
// [start:replay]
import { it } from 'node:test';
import { replayHistories } from '@orcher/sdk/testing';
import './checkout'; // importing registers the workflows to replay

// Replays every run saved by `orcher workflow export --out histories`
// against the workflows imported above. No engine is needed.
it('replays the open runs on this code', async () => {
  const report = await replayHistories('histories');
  report.assertReplays();
});
// [end:replay]
