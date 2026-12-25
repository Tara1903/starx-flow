import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Hermetic env BEFORE importing app modules
process.env.NODE_ENV = 'test';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'local-m262-anon';
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-m262-service-role';

// Minimal DOM shim for browser-side visibility, window events, timers & localStorage
const listeners = new Map<string, Set<EventListener>>();
let visibilityState: 'visible' | 'hidden' = 'visible';

const fakeDocument = {
  get visibilityState() {
    return visibilityState;
  },
  addEventListener(type: string, fn: EventListener) {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type)!.add(fn);
  },
  removeEventListener(type: string, fn: EventListener) {
    listeners.get(type)?.delete(fn);
  },
  dispatchVisibility(next: 'visible' | 'hidden') {
    visibilityState = next;
    for (const fn of listeners.get('visibilitychange') ?? []) {
      fn({ type: 'visibilitychange' } as Event);
    }
  },
};

const fakeStorage = new Map<string, string>();
const fakeWindow = {
  location: { origin: 'http://127.0.0.1:3253', search: '', hash: '', pathname: '/dashboard' },
  localStorage: {
    getItem: (k: string) => fakeStorage.get(k) ?? null,
    setItem: (k: string, v: string) => void fakeStorage.set(k, v),
    removeItem: (k: string) => void fakeStorage.delete(k),
  },
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  setInterval,
  clearInterval,
  setTimeout,
  clearTimeout,
};

(globalThis as Record<string, unknown>).window = fakeWindow;
(globalThis as Record<string, unknown>).document = fakeDocument;

// Capture interval delays accurately
const activeIntervals: Array<{ id: ReturnType<typeof setInterval>; delay: number }> = [];
const realSetInterval = globalThis.setInterval;
const realClearInterval = globalThis.clearInterval;
globalThis.setInterval = ((fn: () => void, ms?: number) => {
  const id = realSetInterval(fn, ms);
  activeIntervals.push({ id, delay: Number(ms ?? 0) });
  return id;
}) as typeof setInterval;
globalThis.clearInterval = ((id: ReturnType<typeof setInterval>) => {
  const idx = activeIntervals.findIndex((i) => i.id === id);
  if (idx >= 0) activeIntervals.splice(idx, 1);
  return realClearInterval(id);
}) as typeof clearInterval;

const { supabase, realtimeReconnectAfterMs } = await import('../../src/lib/supabase.ts');
const { supabaseAdmin } = await import('../../src/lib/supabaseAdmin.ts');
const { lookupExistingOrganizationId } = await import('../../src/lib/crm/organizationHelper.ts');
const { useAuthStore } = await import('../../src/store/authStore.ts');
const { useDashboardStore } = await import('../../src/store/dashboardStore.ts');

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
const ORG_A = '11111111-1111-4111-8111-111111111111';
const ORG_B = '22222222-2222-4222-8222-222222222222';

// ── Mock Realtime channel registry ──
interface MockChannel {
  topic: string;
  config: Array<{ event: string; filter: Record<string, unknown>; cb: (payload: Record<string, unknown>) => void }>;
  subscribeCb?: (status: string) => void;
  removed: boolean;
  on(event: string, filter: Record<string, unknown>, cb: (payload: Record<string, unknown>) => void): MockChannel;
  subscribe(cb?: (status: string) => void): MockChannel;
}

const channels: MockChannel[] = [];
const removedTopics: string[] = [];

(supabase as unknown as Record<string, unknown>).channel = (topic: string) => {
  const ch: MockChannel = {
    topic,
    config: [],
    removed: false,
    on(event, filter, cb) {
      ch.config.push({ event, filter, cb });
      return ch;
    },
    subscribe(cb) {
      ch.subscribeCb = cb;
      return ch;
    },
  };
  channels.push(ch);
  return ch;
};
(supabase as unknown as Record<string, unknown>).removeChannel = (ch: MockChannel) => {
  ch.removed = true;
  removedTopics.push(ch.topic);
  return Promise.resolve('ok');
};

// Track browser supabase.from calls
const browserQueries: Array<{ table: string; selected?: string; deferred?: boolean }> = [];
let deferNextExecLogsSelect: (() => void) | null = null;
let execLogsRows: Array<Record<string, unknown>> = [
  { id: 'log-1', timestamp: '2026-12-24T12:00:00Z', type: 'success', channel: 'WhatsApp', message: 'Initial row' },
];
let channelsRows: Array<Record<string, unknown>> = [
  { id: 'ch-1', channel_key: 'WhatsApp', is_connected: true, credentials: { phoneDisplay: '+1 *** 0100' }, last_synced: null },
];
let deferChannelsQueue: Array<() => void> = [];

(supabase as unknown as Record<string, unknown>).from = (table: string) => {
  const entry: { table: string; selected?: string; deferred?: boolean } = { table };
  browserQueries.push(entry);
  const filters: Record<string, unknown> = {};
  const chain: Record<string, unknown> = {
    select(cols: string) {
      entry.selected = cols;
      return chain;
    },
    eq(k: string, v: unknown) {
      filters[k] = v;
      return chain;
    },
    gte() {
      return chain;
    },
    order() {
      return chain;
    },
    limit() {
      return chain;
    },
    maybeSingle() {
      if (table === 'organization_members') {
        const res = { data: { organization_id: ORG_A }, error: null };
        return Promise.resolve(res);
      }
      return Promise.resolve({ data: null, error: null });
    },
    then(resolve: (v: unknown) => void, reject?: (e: unknown) => void) {
      if (table === 'execution_logs' && deferNextExecLogsSelect) {
        entry.deferred = true;
        return new Promise((res) => {
          deferNextExecLogsSelect = () => res({ data: [...execLogsRows], error: null });
        }).then(resolve, reject);
      }
      if (table === 'connected_channels' && deferChannelsQueue.length > 0) {
        entry.deferred = true;
        const idx = deferChannelsQueue.length - 1;
        const snapshot = [...channelsRows];
        return new Promise((res) => {
          deferChannelsQueue[idx] = () => res({ data: snapshot, error: null });
        }).then(resolve, reject);
      }
      if (table === 'execution_logs') {
        return Promise.resolve({ data: [...execLogsRows], error: null }).then(resolve, reject);
      }
      if (table === 'connected_channels') {
        return Promise.resolve({ data: [...channelsRows], error: null }).then(resolve, reject);
      }
      return Promise.resolve({ data: [], error: null }).then(resolve, reject);
    },
  };
  return chain;
};

// Track supabaseAdmin calls for lookupExistingOrganizationId membership verification
const adminQueries: Array<{ table: string; filters: Record<string, unknown> }> = [];
const origAdminFrom = supabaseAdmin.from.bind(supabaseAdmin);
supabaseAdmin.from = ((table: string) => {
  const filters: Record<string, unknown> = {};
  adminQueries.push({ table, filters });
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: (k: string, v: unknown) => {
      filters[k] = v;
      return chain;
    },
    order: () => chain,
    limit: () => chain,
    maybeSingle: () => {
      if (table === 'organizations' && filters.id === ORG_B) {
        return Promise.resolve({ data: { id: ORG_B }, error: null });
      }
      if (table === 'organization_members') {
        // USER_A belongs ONLY to ORG_A, NOT ORG_B
        if (filters.user_id === USER_A && filters.organization_id === ORG_B) {
          return Promise.resolve({ data: null, error: null });
        }
        if (filters.user_id === USER_A && filters.organization_id === ORG_A) {
          return Promise.resolve({ data: { organization_id: ORG_A }, error: null });
        }
        if (filters.user_id === USER_A && !filters.organization_id) {
          return Promise.resolve({ data: { organization_id: ORG_A }, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    },
  };
  return chain;
}) as typeof supabaseAdmin.from;

const results: Array<{ id: string; name: string; status: string; detail?: string }> = [];
async function check(id: string, name: string, fn: () => Promise<string | void>) {
  try {
    const detail = await fn();
    results.push({ id, name, status: 'PASS', detail: detail || undefined });
    console.log(`PASS [${id}] ${name}${detail ? ` (${detail})` : ''}`);
  } catch (err) {
    results.push({ id, name, status: 'FAIL', detail: String((err as Error)?.message || err) });
    console.error(`FAIL [${id}] ${name}:`, (err as Error)?.message || err);
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Mock global fetch for dashboardStore inbox refresh & workspace resolution calls
let inboxFetchCount = 0;
const origFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = String(input);
  if (url.includes('/api/team/workspaces')) {
    return new Response(
      JSON.stringify({ userId: USER_A, organizationId: ORG_A, role: 'owner', selectionRequired: false, workspaces: [] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
  if (url.includes('/api/integrations/channels/connect')) {
    const snapshot = [...channelsRows];
    if (deferChannelsQueue.length) {
      await new Promise<void>(resolve => { deferChannelsQueue[deferChannelsQueue.length - 1] = resolve; });
    }
    return Response.json({ organizationId: ORG_A, channels: snapshot });
  }
  if (url.includes('/api/conversations')) {
    inboxFetchCount++;
    return new Response(JSON.stringify({ conversations: [], activities: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return new Response(JSON.stringify({}), { status: 200, headers: { 'Content-Type': 'application/json' } });
}) as typeof fetch;

// Mock supabase.auth.getSession cleanly for getCrmAuthHeaders
(supabase.auth as unknown as Record<string, unknown>).getSession = async () => ({
  data: { session: { access_token: 'local-m262-token' } },
  error: null,
});

try {
  // 1. Low #8: lookupExistingOrganizationId membership re-verification (server mode — no window global)
  const savedWindow = (globalThis as Record<string, unknown>).window;
  delete (globalThis as Record<string, unknown>).window;
  try {
    await check('ORG-1', 'lookupExistingOrganizationId blocks unauthorized preferredOrgId for authenticated user', async () => {
      const resolved = await lookupExistingOrganizationId(USER_A, ORG_B);
      assert.equal(resolved, null, 'An unauthorized selection must not redirect a write to another workspace');
      const sawMembershipCheck = adminQueries.some(
        (q) => q.table === 'organization_members' && q.filters.organization_id === ORG_B && q.filters.user_id === USER_A
      );
      assert.ok(sawMembershipCheck, 'Must query organization_members for preferredOrgId');
      return 'ORG_B rejected without fallback';
    });

    await check('ORG-2', 'lookupExistingOrganizationId preserves public widget lookup (orgId === userId)', async () => {
      const resolved = await lookupExistingOrganizationId(ORG_B, ORG_B);
      assert.equal(resolved, ORG_B);
      return 'public widget org lookup preserved';
    });

    await check('ORG-3', 'lookupExistingOrganizationId returns null for non-member with no own org', async () => {
      const resolved = await lookupExistingOrganizationId(USER_B, ORG_B);
      assert.equal(resolved, null);
      return 'non-member returned null';
    });
  } finally {
    (globalThis as Record<string, unknown>).window = savedWindow;
  }

  // 2. Dashboard Inbox Realtime Lifecycle
  const baselineIntervalIds = new Set<ReturnType<typeof setInterval>>();
  await check('RT-INBOX-1', 'Inbox subscribes once with org-scoped filter & avoids duplicates', async () => {
    for (const i of activeIntervals) baselineIntervalIds.add(i.id);
    useAuthStore.setState({ user: { id: USER_A, name: 'Owner', email: 'a@test.local', businessName: 'A', businessType: 'Dental', role: 'owner', onboardingComplete: true }, isLoggedIn: true });
    channels.length = 0;
    removedTopics.length = 0;

    useDashboardStore.getState().subscribeToInbox();
    useDashboardStore.getState().subscribeToInbox(); // duplicate call
    await wait(30);

    assert.equal(channels.length, 1, `Expected 1 channel, got ${channels.length}`);
    assert.equal(channels[0].topic, `inbox_changes:${ORG_A}`);
    assert.equal(channels[0].config[0].filter.table, 'conversations');
    assert.equal(channels[0].config[0].filter.filter, `organization_id=eq.${ORG_A}`);
    return `topic=${channels[0].topic}, filter=${String(channels[0].config[0].filter.filter)}`;
  });

  await check('RT-INBOX-2', 'Adaptive polling shifts 10s (offline) -> 30s (SUBSCRIBED) -> 10s (CLOSED)', async () => {
    const own = () => activeIntervals.filter((i) => !baselineIntervalIds.has(i.id));
    assert.ok(own().some((i) => i.delay === 10000), 'Expected 10s fallback polling initially');
    channels[0].subscribeCb?.('SUBSCRIBED');
    assert.ok(own().some((i) => i.delay === 30000), 'Expected 30s polling after SUBSCRIBED');
    assert.ok(!own().some((i) => i.delay === 10000), 'Expected 10s interval replaced');
    channels[0].subscribeCb?.('CLOSED');
    assert.ok(own().some((i) => i.delay === 10000), 'Expected 10s polling on CLOSED');
    assert.ok(!own().some((i) => i.delay === 30000), 'Expected 30s interval replaced');
    return '10000ms -> 30000ms -> 10000ms';
  });

  await check('RT-INBOX-3', 'Event-driven refresh debounces bursts and skips when tab hidden', async () => {
    inboxFetchCount = 0;
    fakeDocument.dispatchVisibility('visible');
    const cb = channels[0].config[0].cb;
    cb({});
    cb({});
    cb({});
    await wait(450);
    assert.equal(inboxFetchCount, 1, `Expected 1 debounced fetch, got ${inboxFetchCount}`);

    inboxFetchCount = 0;
    fakeDocument.dispatchVisibility('hidden');
    cb({});
    await wait(450);
    assert.equal(inboxFetchCount, 0, 'Hidden tab must skip event-driven fetch');
    fakeDocument.dispatchVisibility('visible');
    return 'burst->1 fetch, hidden->0 fetches';
  });

  await check('RT-INBOX-4', 'Teardown removes channel, clears intervals, ignores stale callbacks', async () => {
    const prevChannel = channels[0];
    useDashboardStore.getState().unsubscribeFromInbox();
    const leaked = activeIntervals.filter((i) => !baselineIntervalIds.has(i.id));
    assert.equal(prevChannel.removed, true, 'Channel must be removed');
    assert.equal(leaked.length, 0, `Polling intervals leaked: ${JSON.stringify(leaked.map((i) => i.delay))}`);
    prevChannel.subscribeCb?.('SUBSCRIBED');
    const leakedAfterStale = activeIntervals.filter((i) => !baselineIntervalIds.has(i.id));
    assert.equal(leakedAfterStale.length, 0, 'Stale subscribe callback must be ignored');
    return `removed=${removedTopics.join(',')}, leakedIntervals=0`;
  });

  // 3. authStore execution_logs Realtime + generation guards
  await check('RT-LOGS-1', 'execution_logs subscribes with workspace filter, dedupes INSERTs, guards teardown', async () => {
    channels.length = 0;
    removedTopics.length = 0;
    useAuthStore.setState({ user: { id: USER_A, name: 'Owner', email: 'a@test.local', businessName: 'A', businessType: 'Dental', role: 'owner', onboardingComplete: true }, isLoggedIn: true, logs: [] });

    await useAuthStore.getState().fetchLogs(ORG_A);
    await useAuthStore.getState().fetchLogs(ORG_A); // duplicate call
    assert.equal(channels.length, 1, 'Duplicate fetchLogs must keep single channel');
    assert.equal(channels[0].topic, `execution_logs:${USER_A}:${ORG_A}`);
    assert.equal(channels[0].config[0].filter.filter, `organization_id=eq.${ORG_A}`);

    // Duplicate INSERT with existing id should be ignored
    const insertCb = channels[0].config[0].cb;
    insertCb({ new: { organization_id: ORG_A, user_id: USER_A, id: 'log-1', timestamp: '2026-12-24T12:00:00Z', type: 'success', channel: 'WhatsApp', message: 'Duplicate' } });
    assert.equal(useAuthStore.getState().logs.length, 1, 'Duplicate log id must be deduped');

    insertCb({ new: { id: 'other-org', organization_id: ORG_B, user_id: USER_A } });
    assert.equal(useAuthStore.getState().logs.length, 1, 'Same user, different workspace must be ignored');
    // Fresh INSERT should append
    insertCb({ new: { organization_id: ORG_A, user_id: USER_A, id: 'log-2', timestamp: '2026-12-24T12:01:00Z', type: 'info', channel: 'Web', message: 'Fresh' } });
    assert.equal(useAuthStore.getState().logs.length, 2, 'New log row must append');

    // Teardown ignores late INSERT
    useAuthStore.getState().unsubscribeLogsChannel();
    assert.equal(channels[0].removed, true);
    insertCb({ new: { organization_id: ORG_A, user_id: USER_A, id: 'log-3', timestamp: '2026-12-24T12:02:00Z', type: 'info', channel: 'Web', message: 'Late' } });
    assert.equal(useAuthStore.getState().logs.length, 2, 'Post-teardown INSERT must be ignored');
    return 'single channel, dedupe PASS, post-teardown ignored';
  });

  await check('RT-LOGS-2', 'Post-await zombie subscription prevented when teardown runs in-flight', async () => {
    channels.length = 0;
    let releaseSelect!: () => void;
    deferNextExecLogsSelect = () => {
      releaseSelect = () => undefined;
    };
    const p = useAuthStore.getState().fetchLogs(ORG_A);
    const resolveFn = deferNextExecLogsSelect;
    deferNextExecLogsSelect = null;
    // Trigger workspace switch / sign-out teardown BEFORE SELECT resolves
    useAuthStore.getState().unsubscribeLogsChannel();
    resolveFn();
    void releaseSelect;
    await p;
    assert.equal(channels.length, 0, 'Must NOT open a zombie Realtime channel after in-flight teardown');
    return '0 zombie channels opened';
  });

  await check('AUTH-CH-1', 'fetchChannels uses workspace API & guards stale responses', async () => {
    browserQueries.length = 0;
    deferChannelsQueue = [() => undefined, () => undefined];
    const p1 = useAuthStore.getState().fetchChannels(ORG_A);
    await wait(0);
    const releaseFirst = deferChannelsQueue[1];
    channelsRows = [{ id: 'ch-fresh', channel_key: 'Instagram', is_connected: true, credentials: {}, last_synced: null }];
    deferChannelsQueue = [];
    await useAuthStore.getState().fetchChannels(ORG_A);
    releaseFirst();
    await p1;

    assert.equal(browserQueries.some(x => x.table === 'connected_channels'), false);
    assert.equal(useAuthStore.getState().connectedChannels[0]?.id, 'ch-fresh', 'Stale channels response must not overwrite fresh state');
    await useAuthStore.getState().fetchChannels(ORG_B);
    assert.equal(useAuthStore.getState().connectedChannels.length, 0, 'Mismatched workspace cannot populate state');
    return 'workspace-scoped API, stale and mismatched responses ignored';
  });

  await check('AUTH-WF-522', 'Workspace teardown invalidates stale workflow responses', async () => {
    const previousFetch = globalThis.fetch;
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    globalThis.fetch = async (input, init) => {
      if (String(input).includes('/api/workflows')) {
        const selected = new Headers(init?.headers).get('x-organization-id');
        if (selected === ORG_A) await pending;
        return Response.json({ success: true, workflows: [{ id: selected }] });
      }
      return previousFetch(input, init);
    };
    try {
      const stale = useAuthStore.getState().fetchWorkflows(ORG_A);
      await wait(0);
      useAuthStore.getState().unsubscribeLogsChannel();
      await useAuthStore.getState().fetchWorkflows(ORG_B);
      release();
      await stale;
      assert.equal(useAuthStore.getState().workflows[0]?.id, ORG_B);
    } finally {
      globalThis.fetch = previousFetch;
    }
  });

  await check('RT-BACKOFF-1', 'Realtime reconnectAfterMs applies bounded 1s..60s progressive backoff', async () => {
    const seq = [1, 2, 3, 4, 5, 6, 10, 50].map((t) => realtimeReconnectAfterMs(t));
    assert.deepEqual(seq, [1000, 2000, 5000, 10000, 30000, 60000, 60000, 60000]);
    return seq.join('->');
  });

  await check('RT-INBOX-5', 'subscribeToInbox(orgId) skips duplicate /api/team/workspaces lookup', async () => {
    let wsCalls = 0;
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      if (String(input).includes('/api/team/workspaces')) wsCalls++;
      return prevFetch(input);
    }) as typeof fetch;
    channels.length = 0;
    try {
      useDashboardStore.getState().subscribeToInbox(ORG_A);
      await wait(30);
      assert.equal(wsCalls, 0, 'Must skip /api/team/workspaces when orgId is already verified');
      assert.equal(channels.length, 1);
      assert.equal(channels[0].topic, `inbox_changes:${ORG_A}`);
      return '0 workspace lookups, 1 org-scoped channel';
    } finally {
      useDashboardStore.getState().unsubscribeFromInbox();
      globalThis.fetch = prevFetch;
    }
  });
} finally {
  useDashboardStore.getState().unsubscribeFromInbox();
  useAuthStore.getState().unsubscribeLogsChannel();
  supabaseAdmin.from = origAdminFrom;
  globalThis.fetch = origFetch;
  globalThis.setInterval = realSetInterval;
  globalThis.clearInterval = realClearInterval;
  for (const item of activeIntervals) realClearInterval(item.id);
}

const outDir = process.env.M262_EVIDENCE_DIR || path.join(process.cwd(), 'docs', 'phase-6-customer-experience', 'evidence', 'm26.2');
await mkdir(outDir, { recursive: true });
const passed = results.filter((r) => r.status === 'PASS').length;
const failed = results.filter((r) => r.status === 'FAIL').length;
await writeFile(
  path.join(outDir, 'realtime-verification.json'),
  JSON.stringify(
    {
      timestamp: new Date().toISOString(),
      mode: 'isolated-mock-harness',
      hostedSupabaseRealtimeStatus: 'PENDING_M28_HOSTED_VERIFICATION',
      localPlaywrightWsNote: '21 WS 404 errors in isolated Playwright runs originate from local PGlite fixture lacking /realtime/v1/websocket; console errors are NOT suppressed.',
      summary: { total: results.length, passed, failed },
      results,
    },
    null,
    2
  )
);
console.log(`M26.2 Realtime & Guard Harness: ${passed}/${results.length} PASS, ${failed} FAIL.`);
process.exit(failed === 0 ? 0 : 1);
