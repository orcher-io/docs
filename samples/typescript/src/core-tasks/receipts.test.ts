// Tests for receipts.ts, run with Node's built-in test runner.
// [start:logic]
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { receiptText } from './receipts';

it('shows the amount in dollars', () => {
  assert.equal(receiptText('Maria', 1205), 'Thanks, Maria. You paid $12.05.');
});
// [end:logic]

// [start:workflow]
import { TestWorkflowEnvironment } from '@orcher/sdk/testing';
import { finishOrder } from './receipts';

it('returns the message ID', async () => {
  const env = await TestWorkflowEnvironment.create();
  env.mockTask('send_receipt').returns('msg_test');

  const result = await env.executeWorkflow(finishOrder, { name: 'Maria', cents: 1205 });

  assert.equal(result, 'done, msg_test');
  env.assertTaskCalledWith('send_receipt', { name: 'Maria', cents: 1205 });
  await env.cleanup();
});
// [end:workflow]
