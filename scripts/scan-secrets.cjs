/**
 * scripts/scan-secrets.cjs
 * StarX-Flow Automated Secret Scanner
 *
 * Scans tracked and staged files for accidental credential commits:
 * - NVIDIA API keys (nvapi-...)
 * - OpenAI API keys (sk-...)
 * - Anthropic API keys (sk-ant-...)
 * - Stripe, Gemini, Polar, Resend and Supabase secret keys
 * - Private key blocks and tracked local credential files
 *
 * Excludes documented safe placeholders (e.g. values containing 'your-', 'here', 'placeholder', 'example', '...').
 * Reports locations and rule names only, including for staged files.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const REPO_ROOT = path.resolve(__dirname, '..');
const ENV_TEMPLATES = new Set([
  '.env.example',
  '.env.backend.example',
  '.env.frontend.example',
  '.env.supabase.example',
]);
const LOCAL_CREDENTIAL_FILE = /^(?:auth_config|auth_payload)\.json$/i;
const PLACEHOLDER_VALUE = /your|placeholder|example|dummy|\.\.\./i;

// Narrowly scoped SHA-256 + path + line allowlist for immutable historical Stage 2.6 synthetic redaction tests.
// Changing even 1 character, moving lines, or copying the token elsewhere immediately triggers an alert.
const FROZEN_SYNTHETIC_FIXTURES = new Set([
  'docs/phase-7/evidence/stage-2.6-closure/security-closure.diff:2218:ff6631655a73913ede64d6263c5c01c0f58bd8e0838a8f4df0e6a88b51f0381d',
  'docs/phase-7/evidence/stage-2.6-closure/security-closure.diff:2221:ff6631655a73913ede64d6263c5c01c0f58bd8e0838a8f4df0e6a88b51f0381d',
  'docs/phase-7/evidence/stage-2.6/source-excerpts/test-stage26-security-matrix.ts:182:ff6631655a73913ede64d6263c5c01c0f58bd8e0838a8f4df0e6a88b51f0381d',
  'docs/phase-7/evidence/stage-2.6/source-excerpts/test-stage26-security-matrix.ts:184:ff6631655a73913ede64d6263c5c01c0f58bd8e0838a8f4df0e6a88b51f0381d',
]);

function isFrozenSyntheticFixture(filePath, lineNum, secretVal) {
  const hash = crypto.createHash('sha256').update(secretVal, 'utf8').digest('hex');
  return FROZEN_SYNTHETIC_FIXTURES.has(`${filePath.replace(/\\/g, '/')}:${lineNum}:${hash}`);
}

// File extensions or directories to ignore
const IGNORED_PATHS = [
  /node_modules/,
  /\.next/,
  /\.git/,
  /\.zip$/,
  /\.png$/,
  /\.jpg$/,
  /\.jpeg$/,
  /\.webp$/,
  /\.ico$/,
  /\.pdf$/,
  /\.pptx$/,
  /package-lock\.json$/,
  /skills-lock\.json$/,
  /\.system_generated/,
];

// Patterns to detect
const SECRET_RULES = [
  {
    name: 'NVIDIA API Key',
    regex: /nvapi-[A-Za-z0-9_\-]{20,}/g,
    isPlaceholder: (match) => /your|placeholder|example|\.\.\./i.test(match),
  },
  {
    name: 'OpenAI API Key',
    regex: /sk-(?:proj-)?[A-Za-z0-9_\-]{32,}/g,
    isPlaceholder: (match) => /your|placeholder|example|\.\.\./i.test(match),
  },
  {
    name: 'Anthropic API Key',
    regex: /sk-ant-[A-Za-z0-9_\-]{32,}/g,
    isPlaceholder: (match) => /your|placeholder|example|\.\.\./i.test(match),
  },
  {
    name: 'Stripe Live Secret Key',
    regex: /sk_live_[0-9a-zA-Z]{24,}/g,
    isPlaceholder: (match) => /your|placeholder|example|\.\.\./i.test(match),
  },
  {
    name: 'Private Key Block',
    regex: /-----BEGIN\s+(?:RSA\s+)?PRIVATE\s+KEY-----/g,
    isPlaceholder: () => false,
  },
  {
    name: 'Meta Graph API Access Token',
    regex: /\bEAA[A-Za-z0-9]{24,}\b/g,
    isPlaceholder: (match) => PLACEHOLDER_VALUE.test(match) || /test|mock/i.test(match),
  },
  {
    name: 'Instagram User Access Token',
    regex: /\bIGA[A-Za-z0-9]{24,}\b/g,
    isPlaceholder: (match) => PLACEHOLDER_VALUE.test(match) || /test|mock/i.test(match),
  },
  {
    name: 'Local Dev Meta System User Token Variable',
    regex: /META_DEV_SYSTEM_USER_TOKEN\s*=\s*([^\r\n]+)/g,
    isPlaceholder: (match) => /your|placeholder|example|^\s*META_DEV_SYSTEM_USER_TOKEN\s*=\s*$/i.test(match),
  },
  {
    name: 'Gemini API Key',
    regex: /\bAIza[A-Za-z0-9_-]{35}\b/g,
    isPlaceholder: (match) => PLACEHOLDER_VALUE.test(match),
  },
  {
    name: 'Polar Access Token or Signing Secret',
    regex: /\bpolar_(?:oat|pat|whs)_[A-Za-z0-9_-]{20,}\b/g,
    isPlaceholder: (match) => PLACEHOLDER_VALUE.test(match),
  },
  {
    name: 'Creem API Key or Webhook Secret',
    regex: /\b(?:creem_(?:test_)?[A-Za-z0-9]{16,}|whsec_[A-Za-z0-9_-]{20,})\b/g,
    isPlaceholder: (match) => PLACEHOLDER_VALUE.test(match) || /Creem_/i.test(match),
  },
  {
    name: 'Resend API Key or Supabase Secret Key',
    regex: /\b(?:re_|sb_secret_)[A-Za-z0-9_-]{24,}\b/g,
    isPlaceholder: (match) => PLACEHOLDER_VALUE.test(match),
  },
];

function git(args) {
  return execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8' });
}

function getFilesToScan(stagedOnly = false) {
  try {
    const args = stagedOnly
      ? ['diff', '--cached', '--name-only', '--diff-filter=ACMRT', '-z']
      : ['ls-files', '-z'];
    return [...new Set(git(args).split('\0'))]
      .filter((f) => f.length > 0)
      .filter((f) => !IGNORED_PATHS.some((rx) => rx.test(f)));
  } catch (err) {
    console.error('Error fetching file list from git:', err.message);
    process.exit(1);
  }
}

function scanFile(filePath, stagedOnly) {
  const basename = path.posix.basename(filePath);
  if ((/^\.env/i.test(basename) && !ENV_TEMPLATES.has(filePath)) ||
      LOCAL_CREDENTIAL_FILE.test(basename) || /^supabase\/\.temp\//i.test(filePath)) {
    return [{ rule: 'Tracked local credential file', file: filePath, line: 1 }];
  }
  const fullPath = path.join(REPO_ROOT, filePath);

  let content;
  if (stagedOnly) {
    content = git(['show', `:${filePath}`]);
  } else if (fs.existsSync(fullPath)) {
    content = fs.readFileSync(fullPath, 'utf8');
  } else {
    return [];
  }

  const findings = [];
  const lines = content.split('\n');

  lines.forEach((line, lineIdx) => {
    for (const rule of SECRET_RULES) {
      let match;
      rule.regex.lastIndex = 0;
      while ((match = rule.regex.exec(line)) !== null) {
        const secretVal = match[0];
        if (!rule.isPlaceholder(secretVal) && !isFrozenSyntheticFixture(filePath, lineIdx + 1, secretVal)) {
          findings.push({
            rule: rule.name,
            file: filePath,
            line: lineIdx + 1,
          });
        }
      }
    }
  });

  return findings;
}

function main() {
  const args = process.argv.slice(2);
  const stagedOnly = args.includes('--staged');

  console.log(
    `[StarX-Flow Secret Scanner] Scanning ${stagedOnly ? 'staged' : 'tracked'} files for credentials...`
  );

  const files = getFilesToScan(stagedOnly);
  const allFindings = [];

  for (const file of files) {
    const findings = scanFile(file, stagedOnly);
    if (findings.length > 0) {
      allFindings.push(...findings);
    }
  }

  if (allFindings.length > 0) {
    console.error(
      `\n❌ SECURITY ALERT: Found ${allFindings.length} unredacted secret(s) in repository files:\n`
    );
    for (const f of allFindings) {
      console.error(
        `  - [${f.rule}] ${f.file}:${f.line}`
      );
    }
    console.error(
      '\nPlease remove or sanitize these secrets before committing. Use safe placeholders (e.g. nvapi-your-key-here).'
    );
    process.exit(1);
  } else {
    console.log(
      `✅ Secret scan passed: Checked ${files.length} files. Zero unredacted secrets found.`
    );
    process.exit(0);
  }
}

main();
