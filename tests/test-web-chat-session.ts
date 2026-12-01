import assert from 'node:assert/strict';
import { createOrResumeGuestSession } from '../src/lib/chat/guestSession';

const orgA = '11111111-1111-4111-8111-111111111111';
const orgB = '22222222-2222-4222-8222-222222222222';
const key = 'synthetic-test-key-never-used-for-hosted-data';
const now = Date.UTC(2026, 11, 1);

const first = createOrResumeGuestSession(orgA, null, key, now);
assert(first.token);
const resumed = createOrResumeGuestSession(orgA, first.token, key, now + 1000);
assert.equal(resumed.resumed, true);
assert.equal(resumed.id, first.id);

const crossTenant = createOrResumeGuestSession(orgB, first.token, key, now + 1000);
assert.equal(crossTenant.resumed, false);
assert.notEqual(crossTenant.id, first.id);

const tampered = createOrResumeGuestSession(orgA, first.token!.slice(0, -2) + 'aa', key, now + 1000);
assert.equal(tampered.resumed, false);
assert.notEqual(tampered.id, first.id);

const expired = createOrResumeGuestSession(orgA, first.token, key, now + 31 * 24 * 60 * 60 * 1000);
assert.equal(expired.resumed, false);
assert.notEqual(expired.id, first.id);

const noKey = createOrResumeGuestSession(orgA, first.token, undefined, now + 1000);
assert.equal(noKey.resumed, false);
assert.equal(noKey.token, null);
console.log('Web chat anonymous session passed: signed continuation, cross-workspace isolation, tamper, expiry and no-key fallback.');
