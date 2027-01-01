import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sitemap from '../src/app/sitemap';
import { SEO_CONFIG } from '../src/lib/seoConfig';

/**
 * Targeted regression suite enforcing permanent brand separation, privacy protection,
 * accurate pricing/trial representation, and authoritative contact/entity metadata
 * across both source files AND compiled `.next` production build output.
 */

const ROOT = process.cwd();
const REQUIRE_BUILD = process.argv.includes('--require-build');

function walkFiles(dir: string, exts: Set<string>, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'build') continue;
      walkFiles(full, exts, out);
    } else if (exts.has(path.extname(entry.name).toLowerCase())) {
      out.push(full);
    }
  }
  return out;
}

const FORBIDDEN_BRAND_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Legacy brand (StarX Alpha Labs)', regex: /starx[\s_-]*alpha[\s_-]*labs/i },
  { label: 'Legacy brand (StarX Alpha)', regex: /starx[\s_-]*alpha/i },
  { label: 'Legacy brand (StarX Labs)', regex: /starx[\s_-]*labs/i },
  { label: 'Legacy domain (starxalphalabs)', regex: /starxalphalabs/i },
  { label: 'Legacy relationship disclaimer', regex: /(?:developed|powered|cultivated|subsidiary|spin-?off|independent|formerly\s+part)\s+(?:by|of|from)\s+starx\s*(?:alpha\s*)?labs/i },
  { label: 'Incorrect schema parentOrganization', regex: /"parentOrganization"\s*:/i },
  { label: 'Incorrect schema subOrganization', regex: /"subOrganization"\s*:/i },
  { label: 'Incorrect schema memberOf', regex: /"memberOf"\s*:/i },
];

const FORBIDDEN_PRIVACY_AND_STALE_PATTERNS: Array<{ label: string; regex: RegExp; skipFiles?: RegExp }> = [
  { label: 'Schema PostalAddress exposure', regex: /"PostalAddress"|"@type"\s*:\s*"PostalAddress"/i },
  { label: 'Schema streetAddress exposure', regex: /"streetAddress"\s*:/i },
  { label: 'Schema addressLocality/postalCode exposure', regex: /"(?:addressLocality|postalCode)"\s*:/i },
  { label: 'Schema GeoCoordinates/hasMap exposure', regex: /"(?:GeoCoordinates|hasMap)"\s*:/i },
  { label: 'Outdated 14-day trial claim', regex: /\b14[-\s]day\s+free\s+trial\b/i, skipFiles: /docs[\\/]audit|tests[\\/]/i },
];

// Opaque SHA-256 digests of normalized 2-token private-address markers (no plaintext PII in repo)
const FORBIDDEN_PRIVACY_BIGRAM_HASHES = new Set([
  '8ed5c8b89c307d64132c0d0dce94951cea5dcc604d56e897decbd99e84a65180',
  '2cc395a6279719082d98a947db9e1047827e3aeeb324b09ca168bb68ab15cc06',
  'c3c7340a035301818d6a8f96e1e45d980272626027476c62124a0981c4feb245',
]);

function checkTextContent(filePath: string, content: string, isBuildOutput: boolean) {
  const rel = path.relative(ROOT, filePath);
  for (const rule of FORBIDDEN_BRAND_PATTERNS) {
    assert.ok(!rule.regex.test(content), `[${isBuildOutput ? 'BUILD' : 'SRC'}] ${rel} matched forbidden ${rule.label}`);
  }
  for (const rule of FORBIDDEN_PRIVACY_AND_STALE_PATTERNS) {
    if (!isBuildOutput && rule.skipFiles?.test(rel)) continue;
    assert.ok(!rule.regex.test(content), `[${isBuildOutput ? 'BUILD' : 'SRC'}] ${rel} matched forbidden ${rule.label}`);
  }
  const tokens = content.toLowerCase().match(/[a-z0-9]+/g) || [];
  for (let i = 0; i < tokens.length - 1; i++) {
    const h = crypto.createHash('sha256').update(`${tokens[i]} ${tokens[i + 1]}`).digest('hex');
    assert.ok(
      !FORBIDDEN_PRIVACY_BIGRAM_HASHES.has(h),
      `[${isBuildOutput ? 'BUILD' : 'SRC'}] ${rel} matched forbidden private address marker`
    );
  }
}

async function run() {
  console.log('================================================================');
  console.log(' STARX FLOW: BRAND SEPARATION, PRIVACY & BUILD OUTPUT AUDIT');
  console.log('================================================================\n');

  // 1. Scan source, public text assets, README, and mobile shared/Android metadata
  const sourceExts = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.md', '.txt', '.kt', '.xml']);
  const sourceTargets = [
    ...walkFiles(path.join(ROOT, 'src'), sourceExts),
    ...walkFiles(path.join(ROOT, 'public'), sourceExts),
    ...walkFiles(path.join(ROOT, 'mobile', 'shared', 'src'), sourceExts),
    ...walkFiles(path.join(ROOT, 'mobile', 'composeApp', 'src'), sourceExts),
    path.join(ROOT, 'README.md'),
  ].filter((p) => fs.existsSync(p));

  for (const f of sourceTargets) {
    // Allow internal Resend inbound technical label in SettingsSection, but check all brand/privacy rules everywhere
    const content = fs.readFileSync(f, 'utf8');
    checkTextContent(f, content, false);
  }
  console.log(`✓ Audited ${sourceTargets.length} source/public/mobile files (0 legacy brand or privacy violations).`);

  // 2. Verify authoritative identity, pricing & contact across public assets
  const llms = fs.readFileSync(path.join(ROOT, 'public', 'llms.txt'), 'utf8');
  const llmsFull = fs.readFileSync(path.join(ROOT, 'public', 'llms-full.txt'), 'utf8');
  const about = fs.readFileSync(path.join(ROOT, 'src', 'app', 'about', 'AboutClient.tsx'), 'utf8');
  const terms = fs.readFileSync(path.join(ROOT, 'src', 'app', 'terms', 'TermsClient.tsx'), 'utf8');
  const supportTs = fs.readFileSync(path.join(ROOT, 'src', 'lib', 'support.ts'), 'utf8');

  for (const doc of [
    { name: 'public/llms.txt', text: llms },
    { name: 'public/llms-full.txt', text: llmsFull },
  ]) {
    assert.ok(doc.text.includes('Tara Singh'), `${doc.name} mentions Founder Tara Singh`);
    assert.ok(doc.text.includes('business.starxflow@gmail.com'), `${doc.name} uses business.starxflow@gmail.com`);
    assert.ok(!doc.text.includes('aisilalune.resend.app'), `${doc.name} does not leak internal Resend inbox`);
    for (const p of ['$19', '$29', '$59', '$99', 'https://starx-flow.runs-on.dev']) {
      assert.ok(doc.text.includes(p), `${doc.name} includes "${p}"`);
    }
    assert.ok(/7-day free trial/i.test(doc.text), `${doc.name} includes "7-day free trial"`);
  }
  assert.ok(about.includes('Tara Singh') && about.includes('AI-powered Business Operating System'), '/about displays Founder & product identity');
  assert.ok(['$19', '$29', '$59', '$99', '7-day free trial'].every((p) => terms.includes(p)), '/terms reflects all 4 plans and 7-day trial');
  assert.ok(supportTs.includes("'business.starxflow@gmail.com'"), 'DEFAULT_SUPPORT_EMAIL is business.starxflow@gmail.com');
  console.log('✓ Authoritative identity, pricing ($19/$29/$59/$99), 7-day trial, and business email verified across source.');

  // 3. Scan compiled `.next` production output when present (or mandatory with --require-build)
  const nextServerAppDir = path.join(ROOT, '.next', 'server', 'app');
  const nextStaticDir = path.join(ROOT, '.next', 'static');
  const hasBuild = fs.existsSync(nextServerAppDir);

  if (REQUIRE_BUILD) {
    assert.ok(hasBuild, '.next/server/app build output must exist when --require-build is set');
  }

  if (hasBuild) {
    const htmlFiles = walkFiles(nextServerAppDir, new Set(['.html']));
    const staticChunks = walkFiles(nextStaticDir, new Set(['.js', '.txt']));
    const builtFiles = [...htmlFiles, ...staticChunks];

    assert.ok(htmlFiles.length > 0, 'Compiled .next/server/app HTML files exist');
    for (const f of builtFiles) {
      const content = fs.readFileSync(f, 'utf8');
      checkTextContent(f, content, true);
    }

    const indexHtml = fs.readFileSync(path.join(nextServerAppDir, 'index.html'), 'utf8');
    const aboutHtml = fs.readFileSync(path.join(nextServerAppDir, 'about.html'), 'utf8');
    assert.ok(indexHtml.includes('business.starxflow@gmail.com'), 'Built index.html includes business.starxflow@gmail.com');
    assert.ok(indexHtml.includes('Tara Singh'), 'Built index.html JSON-LD includes Tara Singh');
    assert.ok(indexHtml.includes('"sameAs"') && indexHtml.includes('"disambiguatingDescription"'), 'Built index.html JSON-LD includes sameAs and disambiguatingDescription');
    assert.ok(indexHtml.includes('"lowPrice":19') && indexHtml.includes('"highPrice":990') && indexHtml.includes('"offerCount":8'), 'Built index.html SoftwareApplication offers cover 8 monthly/annual offers ($19-$990)');
    assert.ok(aboutHtml.includes('Tara Singh') && aboutHtml.includes('business.starxflow@gmail.com'), 'Built about.html renders Founder and business email visibly');

    // Enforce zero duplicate "| StarX Flow | StarX Flow" titles across ALL compiled HTML
    for (const f of htmlFiles) {
      const html = fs.readFileSync(f, 'utf8');
      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      if (titleMatch) {
        assert.ok(
          !/\|\s*StarX Flow(?:\s+QA)?\s*\|\s*StarX Flow/i.test(titleMatch[1]),
          `[BUILD] ${path.relative(ROOT, f)} has duplicated StarX Flow title suffix: "${titleMatch[1]}"`
        );
      }
    }

    // Enforce canonical + og:image on every compiled sitemap page
    let checkedStatic = 0;
    const skippedDynamic: string[] = [];
    for (const entry of sitemap()) {
      const relPath = entry.url.replace(SEO_CONFIG.siteUrl, '');
      const htmlCandidate = relPath === '' ? 'index.html' : `${relPath.replace(/^\//, '')}.html`;
      const fullCandidate = path.join(nextServerAppDir, htmlCandidate);
      if (fs.existsSync(fullCandidate)) {
        const html = fs.readFileSync(fullCandidate, 'utf8');
        assert.ok(/rel="canonical"/i.test(html), `[BUILD] ${htmlCandidate} includes rel="canonical"`);
        assert.ok(/property="og:image"/i.test(html), `[BUILD] ${htmlCandidate} includes property="og:image"`);
        checkedStatic++;
      } else {
        skippedDynamic.push(relPath || '/');
      }
    }
    console.log(`✓ Verified canonical + og:image on ${checkedStatic}/${sitemap().length} static sitemap HTML pages (dynamic skipped: ${skippedDynamic.join(', ') || 'none'}).`);

    // Enforce rich-result JSON-LD on key pages and noindex on auth routes
    for (const [file, marker] of [
      ['pricing.html', '"FAQPage"'],
      ['pricing.html', '"Offer"'],
      ['download.html', '"SoftwareApplication"'],
      ['docs/connect.html', '"TechArticle"'],
      ['resources/articles/calendar-integration.html', '"datePublished"'],
    ] as const) {
      const fp = path.join(nextServerAppDir, file);
      assert.ok(fs.existsSync(fp), `[BUILD] ${file} exists`);
      assert.ok(fs.readFileSync(fp, 'utf8').includes(marker), `[BUILD] ${file} contains ${marker}`);
    }
    for (const authFile of ['login.html', 'signup.html', 'chat.html', 'pair.html']) {
      const fp = path.join(nextServerAppDir, authFile);
      if (fs.existsSync(fp)) {
        assert.ok(/noindex/i.test(fs.readFileSync(fp, 'utf8')), `[BUILD] ${authFile} emits noindex`);
      }
    }
    console.log(`✓ Audited ${builtFiles.length} built HTML/JS production artifacts in .next/ (0 violations).`);
  } else {
    console.log('ℹ .next/server/app not built yet; skipping compiled artifact scan (run npm run build first or pass --require-build).');
  }

  console.log('\nBRAND SEPARATION, PRIVACY & OUTPUT VERIFICATION PASSED!');
}

run().catch((err) => {
  console.error('BRAND/SEO AUDIT FAILED:', err);
  process.exit(1);
});
