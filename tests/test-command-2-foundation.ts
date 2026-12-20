import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import {
  legacyRoleToPlatformRole,
  PLATFORM_ROLE_KEYS,
  resolvePermissionsForRoles,
  ROLE_PERMISSION_MAP,
  STEP_UP_REQUIRED_PERMISSIONS,
} from '@/lib/command/permissions';
import { signCommandContext, verifyCommandContext } from '@/lib/command/context';
import { redactAuditValue } from '@/lib/command/audit';
import { buildSafeCsv, escapeCsvCell } from '@/lib/command/csv';
import { verifyCommandSameOrigin } from '@/lib/command/auth';
import { issueSignedAuthorizationCode, exchangeOAuthAuthorizationCode } from '@/lib/sales/oauthServer';
import { verifyBrowserSameOrigin } from '@/lib/sales/capabilityProfile';

let passed = 0;
function check(cond: boolean, label: string) {
  assert.ok(cond, label);
  console.log(`  [PASS] ${label}`);
  passed++;
}

async function main() {
  console.log('=== StarX Command 2.0 — Phase 1 Foundation Security Tests ===');

  // 1. 9-role permission separation & legacy mapping
  check(PLATFORM_ROLE_KEYS.length === 9, 'Exactly 9 platform roles defined');
  check(legacyRoleToPlatformRole('super_admin') === 'founder_owner', 'super_admin maps to founder_owner');
  check(legacyRoleToPlatformRole('admin') === 'platform_admin', 'admin maps to platform_admin');
  check(legacyRoleToPlatformRole('owner') === null, 'Workspace owner does NOT map to any platform role');
  check(legacyRoleToPlatformRole('user') === null, 'Ordinary user does NOT map to any platform role');

  const supportPerms = resolvePermissionsForRoles(['support_operator']);
  check(!supportPerms.has('vault.rotate'), 'support_operator cannot rotate vault credentials');
  check(!supportPerms.has('billing.execute'), 'support_operator cannot execute refunds');
  check(!supportPerms.has('executive.approve'), 'support_operator cannot approve executive actions');
  check(STEP_UP_REQUIRED_PERMISSIONS.has('vault.rotate'), 'vault.rotate requires step-up');
  check(STEP_UP_REQUIRED_PERMISSIONS.has('executive.approve'), 'executive.approve requires step-up');
  check(!ROLE_PERMISSION_MAP.platform_admin.includes('roles.configure'), 'platform_admin cannot grant platform roles');
  check(ROLE_PERMISSION_MAP.founder_owner.includes('executive.approve'), 'founder_owner holds executive.approve');

  // 2. Signed context cookie tamper & expiry checks
  const token = signCommandContext({ sid: 'sess-1', userId: 'u-1', mode: 'platform' }, 300);
  const verified = verifyCommandContext(token);
  check(verified?.userId === 'u-1' && verified?.mode === 'platform', 'Valid signed context verifies');
  const [payload, sig] = token.split('.');
  const forgedPayload = Buffer.from(JSON.stringify({ sid: 'sess-1', userId: 'u-1', mode: 'support', targetOrgId: 'evil', iat: 1, exp: 9999999999 })).toString('base64url');
  check(verifyCommandContext(`${forgedPayload}.${sig}`) === null, 'Tampered context payload rejected');
  check(verifyCommandContext(`${payload}.invalidsig`) === null, 'Invalid context signature rejected');
  const expired = signCommandContext({ sid: 'sess-1', userId: 'u-1', mode: 'platform' }, -10);
  check(verifyCommandContext(expired) === null, 'Expired context token rejected');

  // 3. Audit redaction
  const redacted = redactAuditValue({
    apiKey: 'nvapi-secret123',
    nested: { password: 'pw', safe: 'ok' },
    note: 'enc:v1:abc:def:ghi',
  }) as { apiKey: string; nested: { password: string; safe: string }; note: string };
  check(redacted.apiKey === '[REDACTED]', 'apiKey redacted in audit');
  check(redacted.nested.password === '[REDACTED]' && redacted.nested.safe === 'ok', 'nested password redacted, safe preserved');
  check(redacted.note === '[REDACTED_SECRET]', 'encrypted secret pattern redacted inside non-secret key');

  // 4. CSV formula neutralization
  check(escapeCsvCell('=CMD("calc")') === '"\'=CMD(""calc"")"', 'Leading = formula neutralized and quoted');
  check(escapeCsvCell('+1+2') === "'+1+2", 'Leading + formula neutralized');
  check(escapeCsvCell('@SUM(A1)') === "'@SUM(A1)", 'Leading @ formula neutralized');
  check(buildSafeCsv(['a', 'b'], [['1', 'hello, world']]).includes('"hello, world"'), 'RFC 4180 comma quoting');

  // 5. CSRF fail-closed checks
  const noOriginCookieMut = new NextRequest('https://starx-flow.runs-on.dev/api/command/roles', {
    method: 'POST',
    headers: { cookie: 'sb-access-token=abc', host: 'starx-flow.runs-on.dev' },
  });
  check(verifyCommandSameOrigin(noOriginCookieMut, 'cookie') === false, 'Cookie mutation without Origin/Referer blocked (Command)');
  check(verifyBrowserSameOrigin(noOriginCookieMut) === false, 'Cookie mutation without Origin/Referer blocked (Sales)');
  const goodOriginMut = new NextRequest('https://starx-flow.runs-on.dev/api/command/roles', {
    method: 'POST',
    headers: { cookie: 'sb-access-token=abc', host: 'starx-flow.runs-on.dev', origin: 'https://starx-flow.runs-on.dev' },
  });
  check(verifyCommandSameOrigin(goodOriginMut, 'cookie') === true, 'Same-origin cookie mutation allowed');

  // 6. OAuth code single-use JTI replay protection
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const code = issueSignedAuthorizationCode({
    clientId: 'nonexistent-test-client',
    redirectUri: 'http://localhost:3000/cb',
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
    resourceUri: 'http://localhost:3000/api/mcp',
    scopes: ['sales.read'],
    codeChallenge: challenge,
    codeChallengeMethod: 'S256',
  });
  // First call progresses past JTI check (fails at client lookup as expected without DB client)
  let firstErr = '';
  try {
    await exchangeOAuthAuthorizationCode('http://localhost:3000', {
      grant_type: 'authorization_code',
      code,
      client_id: 'nonexistent-test-client',
      redirect_uri: 'http://localhost:3000/cb',
      code_verifier: verifier,
    });
  } catch (e: unknown) {
    firstErr = e instanceof Error ? e.message : String(e);
  }
  check(!firstErr.includes('already been redeemed'), `First OAuth exchange accepts fresh JTI (${firstErr})`);

  let replayErr = '';
  try {
    await exchangeOAuthAuthorizationCode('http://localhost:3000', {
      grant_type: 'authorization_code',
      code,
      client_id: 'nonexistent-test-client',
      redirect_uri: 'http://localhost:3000/cb',
      code_verifier: verifier,
    });
  } catch (e: unknown) {
    replayErr = e instanceof Error ? e.message : String(e);
  }
  check(replayErr.includes('already been redeemed'), 'Replayed OAuth code JTI rejected');

  console.log(`\nALL ${passed} COMMAND 2.0 PHASE 1 FOUNDATION CHECKS PASSED.`);
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
