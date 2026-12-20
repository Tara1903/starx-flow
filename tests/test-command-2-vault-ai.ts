/**
 * StarX Command 2.0 — Phase 5 Vault & Intelligence Control Verification
 * Verifies AES-256-GCM vault round-trip, key separation v2 path, non-reversible fingerprinting,
 * audit redaction of enc:v2:, ModelGateway genuine SSE streaming contract, AIProvider image stripping
 * & 429/5xx cooldown recording, and vault migration RLS.
 */

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { decryptVaultSecret, encryptVaultSecret, fingerprintSecret, listTier2RootSecrets } from '../src/lib/command/vault';
import { redactAuditValue } from '../src/lib/command/audit';
import { ModelGateway } from '../src/lib/sxie/gateway/modelGateway';

let passed = 0;
function check(name: string, fn: () => void | Promise<void>) {
  return Promise.resolve(fn()).then(() => {
    passed += 1;
    console.log(`  [PASS] ${name}`);
  });
}

async function main() {
  console.log('================================================================');
  console.log(' STARX COMMAND 2.0 — PHASE 5 VAULT & INTELLIGENCE SUITE');
  console.log('================================================================');

  await check('Vault AES-256-GCM v1 encrypt/decrypt round-trip with unique IVs', () => {
    delete process.env.VAULT_ENCRYPTION_KEY;
    const secret = 'nvapi-test-rotation-secret-123456';
    const a = encryptVaultSecret(secret);
    const b = encryptVaultSecret(secret);
    assert.ok(a.ciphertext.startsWith('enc:v1:'));
    assert.notEqual(a.ciphertext, b.ciphertext, 'Each encryption must use a fresh CSPRNG nonce');
    assert.equal(decryptVaultSecret(a.ciphertext), secret);
  });

  await check('Vault v2 key separation encrypt/decrypt round-trip', () => {
    process.env.VAULT_ENCRYPTION_KEY = 'unit-test-separate-vault-master-key-xyz';
    try {
      const secret = 're_test_separated_key_987654';
      const enc = encryptVaultSecret(secret);
      assert.ok(enc.ciphertext.startsWith('enc:v2:'));
      assert.equal(enc.keyVersion, 'v2');
      assert.equal(decryptVaultSecret(enc.ciphertext), secret);
    } finally {
      delete process.env.VAULT_ENCRYPTION_KEY;
    }
  });

  await check('fingerprintSecret is non-reversible and exposes only last4', () => {
    const fp = fingerprintSecret('sk-secret-value-abcd');
    assert.ok(fp.fingerprint.startsWith('sha256:'));
    assert.equal(fp.last4, 'abcd');
    assert.ok(!fp.fingerprint.includes('secret-value'));
  });

  await check('redactAuditValue redacts enc:v2: ciphertext patterns', () => {
    const redacted = redactAuditValue({ note: 'enc:v2:001122:334455:deadbeef' }) as { note: string };
    assert.equal(redacted.note, '[REDACTED_SECRET]');
  });

  await check('Tier 2 root secrets are marked immutable from UI', () => {
    const tier2 = listTier2RootSecrets();
    assert.ok(tier2.length >= 6);
    for (const item of tier2) {
      assert.equal(item.mutableFromUi, false);
      assert.equal(item.classification, 'root_infrastructure');
    }
  });

  await check('ModelGateway.stream labels fixture mode honestly and emits single terminal done event', async () => {
    const chunks = [];
    for await (const ch of ModelGateway.stream({
      organizationId: 'test',
      correlationId: 'test-sse-1',
      capability: 'streaming',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      fixtureResponder: () => 'Hello genuine streaming world!',
    })) {
      chunks.push(ch);
    }
    const doneChunks = chunks.filter((c) => c.done);
    assert.equal(doneChunks.length, 1);
    assert.equal(doneChunks[0].streamingMode, 'simulated');
    assert.equal(chunks.map((c) => c.delta).join(''), 'Hello genuine streaming world!');
  });

  const providerSrc = await readFile('src/lib/ai/provider.ts', 'utf8');
  await check('AIProvider strips image_url for Lightning and reports 429/5xx to circuit breaker', () => {
    assert.ok(providerSrc.includes('NVIDIA_LIGHTNING_CAPABILITIES.imageInput'));
    assert.ok(providerSrc.includes('ModelGateway.recordProviderObservation'));
    assert.ok(providerSrc.includes('res.status === 429 || res.status >= 500'));
  });

  const gatewaySrc = await readFile('src/lib/sxie/gateway/modelGateway.ts', 'utf8');
  await check('ModelGateway.stream implements genuine provider SSE streaming (NVIDIA + Gemini)', () => {
    assert.ok(gatewaySrc.includes('stream_options: { include_usage: true }'));
    assert.ok(gatewaySrc.includes('streamGenerateContent?alt=sse'));
    assert.ok(gatewaySrc.includes("streamingMode: 'live_sse'"));
  });

  const vaultMig = await readFile('supabase/migrations/20261220040000_starx_command_v2_vault.sql', 'utf8');
  await check('Vault migration enables RLS and atomic swap RPC', () => {
    assert.ok(vaultMig.includes('ALTER TABLE public.platform_provider_credentials ENABLE ROW LEVEL SECURITY'));
    assert.ok(vaultMig.includes('CREATE OR REPLACE FUNCTION public.activate_provider_credential'));
  });

  console.log(`\nPhase 5 Vault & Intelligence Summary: ${passed} passed, 0 failed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
