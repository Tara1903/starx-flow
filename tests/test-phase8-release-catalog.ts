import assert from 'node:assert/strict';
import {
  PHASE8_ANDROID_TAG,
  PHASE8_COMPANION_TAG,
  PHASE8_LATEST_TAG,
  PHASE8_RELEASE_TAG,
  PLATFORM_RELEASES,
  buildUnifiedReleaseCatalogPayload,
  detectClientPlatform,
  getPrimaryDownloadArtifact,
} from '../src/lib/releases/platformCatalog';

const SHA_RE = /^[0-9a-f]{64}$/;
const ALLOWED_GH_PREFIXES = [
  `https://github.com/Tara1903/starx-flow-releases/releases/download/${PHASE8_LATEST_TAG}/`,
  `https://github.com/Tara1903/starx-flow-releases/releases/download/${PHASE8_RELEASE_TAG}/`,
  `https://github.com/Tara1903/starx-flow-releases/releases/download/${PHASE8_ANDROID_TAG}/`,
  `https://github.com/Tara1903/starx-flow-releases/releases/download/${PHASE8_COMPANION_TAG}/`,
];

assert.ok(PLATFORM_RELEASES.length >= 10, 'Catalog must cover all StarX Flow platforms');

const seenIds = new Set<string>();
const seenArtifacts = new Set<string>();

for (const entry of PLATFORM_RELEASES) {
  assert.ok(!seenIds.has(entry.id), `Duplicate platform id: ${entry.id}`);
  seenIds.add(entry.id);
  assert.ok(entry.version.length >= 3, `Missing version for ${entry.id}`);
  assert.ok(entry.installSteps.length >= 1, `Missing install steps for ${entry.id}`);
  assert.ok(entry.releaseNotes.length >= 1, `Missing release notes for ${entry.id}`);

  if (entry.status === 'verified_direct' || entry.status === 'beta_direct') {
    assert.ok(entry.artifacts.length >= 1, `Direct release ${entry.id} must have >=1 artifact`);
    assert.ok(getPrimaryDownloadArtifact(entry), `Direct release ${entry.id} must have a primary artifact`);
  } else {
    assert.equal(entry.artifacts.length, 0, `Unavailable/PWA entry ${entry.id} must NOT publish binary artifacts`);
    assert.equal(getPrimaryDownloadArtifact(entry), null);
  }

  for (const art of entry.artifacts) {
    assert.ok(!seenArtifacts.has(art.id), `Duplicate artifact id: ${art.id}`);
    seenArtifacts.add(art.id);
    assert.ok(ALLOWED_GH_PREFIXES.some((p) => art.downloadUrl.startsWith(p)), `Unexpected download host: ${art.downloadUrl}`);
    assert.ok(art.bytes > 100_000, `Invalid byte size for ${art.id}: ${art.bytes}`);
    assert.match(art.sha256, SHA_RE, `Invalid SHA-256 for ${art.id}: ${art.sha256}`);
    assert.ok(art.signingSummary.length > 5, `Missing signing summary for ${art.id}`);
  }
}

assert.equal(detectClientPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)').recommendedEntryId, 'windows');
assert.equal(detectClientPlatform('Mozilla/5.0 (Linux; Android 14; SM-S901E)').recommendedEntryId, 'android');
assert.equal(detectClientPlatform('Mozilla/5.0 (X11; CrOS x86_64 14541.0.0)').recommendedEntryId, 'chromeos');
assert.equal(detectClientPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)').recommendedEntryId, 'ios-ipados');
assert.equal(detectClientPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5)', 'MacIntel', 5).recommendedEntryId, 'ios-ipados');
assert.equal(detectClientPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5)', 'MacIntel', 0).recommendedEntryId, 'macos');
assert.equal(detectClientPlatform('Mozilla/5.0 (X11; Linux x86_64)').recommendedEntryId, 'linux');
assert.equal(detectClientPlatform('').recommendedEntryId, 'web-pwa');

const payload = buildUnifiedReleaseCatalogPayload();
assert.equal(payload.releaseTag, PHASE8_LATEST_TAG);
assert.equal(payload.baseReleaseTag, PHASE8_RELEASE_TAG);
assert.match(payload.checksumsSha256, SHA_RE);

console.log(`Phase 8 release catalog checks passed (${PLATFORM_RELEASES.length} platforms, ${seenArtifacts.size} verified artifacts)`);
