import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

// Run the real scheduler in its disposable in-memory mode.
delete process.env.SUPABASE_URL;
delete process.env.NEXT_PUBLIC_SUPABASE_URL;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;

const { ReceptionistJobScheduler: jobs } = await import('../src/lib/jobs/receptionistJobScheduler');
const { OutboundDispatcher } = await import('../src/lib/inbox/outboundDispatcher');
const { processDueJobBatch } = await import('../src/lib/jobs/jobBatchProcessor');
const originalDispatch = OutboundDispatcher.dispatch;
const org = '6f776991-d656-4627-9b11-c4f17e14eba5';
const dispatched: string[] = [];
try {
  OutboundDispatcher.dispatch = async options => {
    dispatched.push(options.conversationId);
    await sleep(100);
    return { success: true, channel: options.channel, delivered: true };
  };
  jobs.clearInMemory();
  for (let i = 0; i < 6; i++) {
    await jobs.scheduleJob({
      organizationId: org, jobType: 'delivery_retry', targetId: `queue-test-${i}`,
      channel: 'web', recipient: 'fixture', payload: { text: 'Fixture' },
    });
  }
  const first = await processDueJobBatch({ batchSize: 6, organizationId: org, maxDurationMs: 80 });
  const waiting = jobs.getInMemoryJobs().filter(job => job.status === 'processing').length;
  const next = await processDueJobBatch({ batchSize: 6, organizationId: org, maxDurationMs: 5000 });
  console.log(JSON.stringify({ firstProcessed: first.processed, waitingForLease: waiting, secondProcessed: next.processed }));
  assert.equal(first.processed, 1);
  assert.equal(first.timedOut, true);
  assert.equal(first.released, 5);
  assert.equal(waiting, 0);
  assert.equal(next.succeeded, 5);
  assert.equal(new Set(dispatched).size, 6);
  assert.ok(jobs.getInMemoryJobs().every(job => job.attempts === 1));

  OutboundDispatcher.dispatch = originalDispatch;
  delete process.env.RESEND_API_KEY;
  const provider = await OutboundDispatcher.dispatch({
    conversationId: 'unconfigured-provider', organizationId: org, channel: 'Email',
    recipient: 'fixture@example.test', text: 'Fixture', requireProvider: true, scheduleRetry: false,
  });
  assert.equal(provider.success, false);
  assert.equal(provider.delivered, false);
  assert.equal(jobs.getInMemoryJobs().length, 6);
} finally {
  OutboundDispatcher.dispatch = originalDispatch;
  jobs.clearInMemory();
}
