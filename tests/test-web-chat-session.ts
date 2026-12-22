import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createOrResumeGuestSession } from '../src/lib/chat/guestSession';

const orgA = '11111111-1111-4111-8111-111111111111';
const orgB = '22222222-2222-4222-8222-222222222222';
const dedicatedKey = 'synthetic-dedicated-web-chat-key-v2-test';
const legacyKey = 'synthetic-legacy-fallback-key-v1-test';
const now = Date.UTC(2026, 11, 22);
const cutoff = Date.UTC(2027, 0, 31, 23, 59, 59);

function makeLegacyV1(org: string, id: string, exp: number, k: string): string {
  const encoded = Buffer.from(JSON.stringify({ v: 1, org, id, exp })).toString('base64url');
  const sig = createHmac('sha256', k).update('starx-web-chat-v1:').update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

// 1. New v2 session uses dedicated secret only
const first = createOrResumeGuestSession(orgA, null, dedicatedKey, { now, legacyVerificationKey: legacyKey, legacyTransitionEndsAtMs: cutoff });
assert(first.token);
assert.equal(first.version, 2);
assert.equal(first.upgradedFromLegacy, false);
const v2Payload = JSON.parse(Buffer.from(first.token.split('.')[0], 'base64url').toString('utf8'));
assert.equal(v2Payload.v, 2);

const resumed = createOrResumeGuestSession(orgA, first.token, dedicatedKey, { now: now + 1000 });
assert.equal(resumed.resumed, true);
assert.equal(resumed.id, first.id);
assert.equal(resumed.upgradedFromLegacy, false);

// 2. Cross-tenant, tamper, expiry, missing dedicated key
const crossTenant = createOrResumeGuestSession(orgB, first.token, dedicatedKey, { now: now + 1000 });
assert.equal(crossTenant.resumed, false);
assert.notEqual(crossTenant.id, first.id);

const tampered = createOrResumeGuestSession(orgA, first.token.slice(0, -2) + 'aa', dedicatedKey, { now: now + 1000 });
assert.equal(tampered.resumed, false);
assert.notEqual(tampered.id, first.id);

const expired = createOrResumeGuestSession(orgA, first.token, dedicatedKey, { now: now + 31 * 24 * 60 * 60 * 1000 });
assert.equal(expired.resumed, false);
assert.notEqual(expired.id, first.id);

const noKey = createOrResumeGuestSession(orgA, first.token, undefined, { now: now + 1000, legacyVerificationKey: legacyKey, legacyTransitionEndsAtMs: cutoff });
assert.equal(noKey.resumed, false);
assert.equal(noKey.token, null, 'Legacy key MUST NEVER issue new tokens when dedicated secret is absent!');

// 3. Bounded legacy v1 resume + automatic upgrade to v2
const legacyId = '33333333-3333-4333-8333-333333333333';
const v1Valid = makeLegacyV1(orgA, legacyId, now + 10 * 24 * 60 * 60 * 1000, legacyKey);
const upgraded = createOrResumeGuestSession(orgA, v1Valid, dedicatedKey, { now, legacyVerificationKey: legacyKey, legacyTransitionEndsAtMs: cutoff });
assert.equal(upgraded.resumed, true);
assert.equal(upgraded.id, legacyId);
assert.equal(upgraded.version, 2);
assert.equal(upgraded.upgradedFromLegacy, true);
assert(upgraded.token && upgraded.token !== v1Valid);
const upPayload = JSON.parse(Buffer.from(upgraded.token.split('.')[0], 'base64url').toString('utf8'));
assert.equal(upPayload.v, 2);

// Upgraded v2 token resumes WITHOUT legacy key
const afterUpgrade = createOrResumeGuestSession(orgA, upgraded.token, dedicatedKey, { now: now + 1000 });
assert.equal(afterUpgrade.resumed, true);
assert.equal(afterUpgrade.id, legacyId);

// 3b. Existing v1 cookie signed with the preserved dedicated WEB_CHAT_SESSION_SECRET also resumes & upgrades to v2!
const v1Dedicated = makeLegacyV1(orgA, legacyId, now + 15 * 24 * 60 * 60 * 1000, dedicatedKey);
const upgradedFromDedV1 = createOrResumeGuestSession(orgA, v1Dedicated, dedicatedKey, { now, legacyTransitionEndsAtMs: cutoff });
assert.equal(upgradedFromDedV1.resumed, true);
assert.equal(upgradedFromDedV1.id, legacyId);
assert.equal(upgradedFromDedV1.version, 2);
assert.equal(upgradedFromDedV1.upgradedFromLegacy, true);

// 4. Legacy v1 rejected AFTER transition cutoff
const afterCutoff = createOrResumeGuestSession(orgA, v1Valid, dedicatedKey, { now: cutoff + 1000, legacyVerificationKey: legacyKey, legacyTransitionEndsAtMs: cutoff });
assert.equal(afterCutoff.resumed, false);
assert.notEqual(afterCutoff.id, legacyId);

// 5. Legacy v1 with expiry exceeding cutoff rejected
const v1PastCutoff = makeLegacyV1(orgA, legacyId, cutoff + 60_000, legacyKey);
const rejectedPastCutoff = createOrResumeGuestSession(orgA, v1PastCutoff, dedicatedKey, { now: cutoff - 1000, legacyVerificationKey: legacyKey, legacyTransitionEndsAtMs: cutoff });
assert.equal(rejectedPastCutoff.resumed, false);

// 6. Legacy key alone cannot mint a new session
const legacyNoMint = createOrResumeGuestSession(orgA, null, undefined, { now, legacyVerificationKey: legacyKey, legacyTransitionEndsAtMs: cutoff });
assert.equal(legacyNoMint.token, null);
assert.equal(legacyNoMint.resumed, false);

console.log('Web chat anonymous session passed: v2 dedicated issuance, bounded v1->v2 upgrade, cutoff enforcement, zero legacy minting, cross-workspace isolation, tamper & expiry.');
