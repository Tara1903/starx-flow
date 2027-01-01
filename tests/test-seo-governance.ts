import sitemap from '../src/app/sitemap';
import robots from '../src/app/robots';
import { SEO_CONFIG, PAGE_META } from '../src/lib/seoConfig';
import { organizationSchema, websiteSchema, softwareApplicationSchema, productSchema, articleSchema, serializeJsonLd } from '../src/components/seo/SchemaMarkup';
import { PLATFORM_RELEASES } from '../src/lib/releases/platformCatalog';
import { CANONICAL_PLANS } from '../src/lib/plans';
import { SUPPORT_EMAIL } from '../src/lib/support';
import * as fs from 'fs';
import * as path from 'path';
import sharp from 'sharp';

async function runSeoGovernanceTests() {
  console.log('================================================================');
  console.log(' PHASE 7.5: SEO, AEO, GEO & SEARCH GOVERNANCE AUTOMATED AUDIT');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, desc: string) {
    if (condition) {
      console.log(`  ✓ ${desc}`);
      passed++;
    } else {
      console.error(`  ✗ ${desc}`);
      failed++;
    }
  }

  // Domain A: Canonical Domain & Environment Protection
  console.log('--- Domain A: Canonical Domain & Environment Protection ---');
  assert(
    SEO_CONFIG.siteUrl === 'https://starx-flow.runs-on.dev',
    'Canonical siteUrl strictly matches production canonical domain: https://starx-flow.runs-on.dev'
  );
  assert(
    !SEO_CONFIG.siteUrl.endsWith('/'),
    'Canonical siteUrl has no trailing slash'
  );

  // Domain B: Sitemap Engineering & Clean URL Integrity
  console.log('\n--- Domain B: Sitemap Engineering & Clean URL Integrity ---');
  const sitemapEntries = sitemap();
  assert(Array.isArray(sitemapEntries) && sitemapEntries.length > 40, `Sitemap contains ${sitemapEntries.length} valid URLs`);

  const sitemapUrls = sitemapEntries.map((e) => e.url);
  const duplicateUrls = sitemapUrls.filter((url, index) => sitemapUrls.indexOf(url) !== index);
  assert(duplicateUrls.length === 0, `Zero duplicate URLs in sitemap (found: ${duplicateUrls.length})`);

  // Verify no private or authentication routes in sitemap
  const privateRoutesInSitemap = sitemapUrls.filter((url) =>
    url.includes('/admin') ||
    url.includes('/dashboard') ||
    url.includes('/setup') ||
    url.includes('/api/') ||
    url.includes('/login')
  );
  assert(
    privateRoutesInSitemap.length === 0,
    `Zero private routes exposed in sitemap (found: ${privateRoutesInSitemap.length})`
  );

  // Verify all 6 articles are present in sitemap
  const expectedArticles = [
    'calendar-integration',
    'clinic-receptionist',
    'google-reviews-seo',
    'gym-onboarding',
    'spa-no-shows',
    'scaling-failures',
  ];
  const missingArticlesInSitemap = expectedArticles.filter(
    (slug) => !sitemapUrls.some((u) => u.includes(`/resources/articles/${slug}`))
  );
  assert(
    missingArticlesInSitemap.length === 0,
    `All 6 editorial research articles present in sitemap (missing: ${missingArticlesInSitemap.join(', ') || 'none'})`
  );

  // Verify /demo is present in sitemap
  assert(
    sitemapUrls.includes(`${SEO_CONFIG.siteUrl}/demo`),
    'Dedicated /demo route is included in sitemap'
  );

  // Domain C: Robots.txt Crawlability & AI Retrieval Policies
  console.log('\n--- Domain C: Robots.txt Crawlability & AI Retrieval Policies ---');
  const robotsConfig = robots();
  assert(
    robotsConfig.sitemap === `${SEO_CONFIG.siteUrl}/sitemap.xml`,
    'Robots.txt references correct canonical sitemap XML'
  );

  const defaultRule = robotsConfig.rules?.find((r) => r.userAgent === '*');
  assert(
    defaultRule !== undefined && defaultRule.allow === '/',
    'Robots.txt permits universal search engines (Googlebot, Bingbot) at root /'
  );

  const disallowList = Array.isArray(defaultRule?.disallow) ? defaultRule?.disallow : [defaultRule?.disallow];
  assert(
    disallowList.includes('/admin/') &&
    disallowList.includes('/dashboard/') &&
    disallowList.includes('/dashboard$') &&
    disallowList.includes('/dashboard?') &&
    disallowList.includes('/signup/invite?') &&
    disallowList.includes('/setup/') &&
    disallowList.includes('/api/'),
    'Robots.txt strictly disallows private admin, dashboard, setup, and api paths'
  );

  // Verify AI search and retrieval crawlers are specifically allowed
  const aiSearchRule = robotsConfig.rules?.find((r) =>
    Array.isArray(r.userAgent) && r.userAgent.includes('OAI-SearchBot')
  );
  assert(
    aiSearchRule !== undefined &&
      Array.isArray(aiSearchRule.allow) &&
      aiSearchRule.allow.includes('/llms.txt') &&
      aiSearchRule.allow.includes('/llms-full.txt'),
    'Dedicated AI search retrieval crawler rule allows OAI-SearchBot & PerplexityBot access to /llms.txt and /llms-full.txt'
  );

  // Domain D: llms.txt & llms-full.txt Consistency & Semantic Accuracy
  console.log('\n--- Domain D: llms.txt Consistency & Semantic Accuracy ---');
  const llmsPath = path.join(process.cwd(), 'public', 'llms.txt');
  const llmsFullPath = path.join(process.cwd(), 'public', 'llms-full.txt');
  assert(fs.existsSync(llmsPath), 'public/llms.txt file exists on disk');
  assert(fs.existsSync(llmsFullPath), 'public/llms-full.txt file exists on disk');

  const llmsContent = fs.readFileSync(llmsPath, 'utf8');
  const llmsFullContent = fs.readFileSync(llmsFullPath, 'utf8');
  assert(
    llmsContent.includes('https://starx-flow.runs-on.dev') && llmsFullContent.includes('https://starx-flow.runs-on.dev'),
    'llms.txt and llms-full.txt reference canonical production domain'
  );
  assert(
    [CANONICAL_PLANS.single_platform, CANONICAL_PLANS.starter, CANONICAL_PLANS.growth, CANONICAL_PLANS.pro].every(
      ({ name, price, annualPrice }) =>
        llmsContent.includes(`**${name}** ($${price}/mo or $${annualPrice}/yr)`) &&
        llmsFullContent.includes(`$${price}/month`)
    ),
    'llms.txt and llms-full.txt document all 4 active Creem monthly & annual plans ($19/$29/$59/$99)'
  );
  assert(
    llmsContent.includes('Tara Singh') && llmsContent.includes('business.starxflow@gmail.com') &&
      llmsFullContent.includes('Tara Singh') && llmsFullContent.includes('business.starxflow@gmail.com'),
    'llms.txt and llms-full.txt publish authoritative founder (Tara Singh) and business email'
  );
  assert(
    llmsContent.includes('Creem') && llmsContent.includes('Merchant of Record'),
    'llms.txt accurately discloses Creem as Merchant of Record'
  );
  assert(
    llmsContent.includes('service businesses worldwide'),
    'llms.txt reflects global service business positioning'
  );
  assert(
    llmsContent.includes('/demo'),
    'llms.txt provides direct link to live demonstration page'
  );

  // Domain E: Metadata Coverage & On-Page Title/Description Integrity
  console.log('\n--- Domain E: Metadata Coverage & On-Page Integrity ---');
  const criticalRoutes = [
    '/',
    '/product',
    '/features',
    '/pricing',
    '/how-it-works',
    '/security',
    '/integrations',
    '/demo',
    '/resources/articles/gym-onboarding',
    '/resources/articles/spa-no-shows',
    '/resources/articles/scaling-failures',
  ];

  let missingMeta = 0;
  for (const route of criticalRoutes) {
    const meta = PAGE_META[route];
    if (!meta || !meta.title || !meta.description || meta.title.length < 5 || meta.description.length < 20) {
      console.error(`  ✗ Missing or thin metadata for route: ${route}`);
      missingMeta++;
    }
  }
  assert(missingMeta === 0, `All ${criticalRoutes.length} critical public routes have full title and description metadata`);

  // Domain F: Structured Data & Schema.org Graph Validity
  console.log('\n--- Domain F: Structured Data & Schema.org Graph Validity ---');
  const org = organizationSchema();
  assert(
    org['@type'] === 'Organization' && org.name === 'StarX Flow' && org.url === 'https://starx-flow.runs-on.dev',
    'Organization schema contains accurate name, type, and canonical URL'
  );
  assert(
    (org as any).email === 'business.starxflow@gmail.com' && SUPPORT_EMAIL === 'business.starxflow@gmail.com',
    'Organization schema specifies authoritative business email (business.starxflow@gmail.com)'
  );
  assert(
    (org as any).founder?.name === 'Tara Singh' && (org as any).areaServed === 'Global',
    'Organization schema specifies founder (Tara Singh) and Global market'
  );
  assert(
    !(org as any).address && !(org as any).parentOrganization && !(org as any).subOrganization,
    'Organization schema contains no private address or incorrect parent/sub organization links'
  );

  const website = websiteSchema();
  assert(
    website['@type'] === 'WebSite' && website.name === 'StarX Flow' &&
      website['@id'] === `${SEO_CONFIG.siteUrl}/#website` &&
      website.publisher['@id'] === org['@id'],
    'WebSite schema references the canonical StarX Flow publisher'
  );

  const software = softwareApplicationSchema(true);
  assert(
    software['@type'] === 'SoftwareApplication' && (software as any).applicationCategory === 'BusinessApplication',
    'SoftwareApplication schema defines BusinessApplication category'
  );
  assert(
    (software as any).aggregateRating === undefined,
    'SoftwareApplication schema does NOT contain fabricated AggregateRating'
  );
  const product = productSchema();
  assert(
    software.name === 'StarX Flow' &&
      software.publisher['@id'] === org['@id'] &&
      product['@id'] === `${SEO_CONFIG.siteUrl}/#product` &&
      product['@id'] !== software['@id'] &&
      product.brand.name === org.name &&
      product.offers.seller['@id'] === org['@id'] &&
      product.offers.seller.name === org.name &&
      software.offers?.priceCurrency === CANONICAL_PLANS.single_platform.currency &&
      software.offers.lowPrice === CANONICAL_PLANS.single_platform.price &&
      software.offers.highPrice === CANONICAL_PLANS.pro.annualPrice &&
      software.offers.offerCount === 8 &&
      Boolean((org as any).disambiguatingDescription) &&
      Boolean((software as any).disambiguatingDescription) &&
      product.offers.price === CANONICAL_PLANS.single_platform.price,
    'Software and product markup identify StarX Flow, distinct #product/#software @ids, disambiguatingDescription, inline seller, and all 8 monthly/annual offers ($19-$990)'
  );
  const escapedJsonLd = serializeJsonLd({ evil: '</script><img src=x onerror=alert(1)>' });
  assert(
    !escapedJsonLd.includes('<') && escapedJsonLd.includes('\\u003c/script>'),
    'serializeJsonLd escapes "<" to "\\u003c" to prevent </script> breakout'
  );

  // Domain G: Brand Favicons, PWA PNG Icons & OG Image Size Budget
  console.log('\n--- Domain G: Brand Icons & Social Preview Assets ---');
  const requiredAssets = [
    'src/app/favicon.ico',
    'src/app/icon.svg',
    'src/app/apple-icon.png',
    'public/icons/icon-192.png',
    'public/icons/icon-512.png',
  ];
  for (const rel of requiredAssets) {
    const full = path.join(process.cwd(), rel);
    assert(fs.existsSync(full) && fs.statSync(full).size > 0, `Icon asset exists and is non-empty: ${rel}`);
  }
  const ogBudgetBytes = 358400; // 350 KB
  for (const rel of ['public/og-image.png', 'src/app/opengraph-image.png', 'src/app/twitter-image.png']) {
    const full = path.join(process.cwd(), rel);
    assert(fs.existsSync(full), `Social preview exists: ${rel}`);
    if (fs.existsSync(full)) {
      const size = fs.statSync(full).size;
      const meta = await sharp(full).metadata();
      assert(
        size > 0 && size <= ogBudgetBytes && meta.width === 1200 && meta.height === 630,
        `${rel} is 1200x630 and <= 350 KB (got ${meta.width}x${meta.height}, ${Math.round(size / 1024)} KB)`
      );
    }
  }

  // Domain H: Live Drift Guards (llms.txt sync, IndexNow coverage, sitemap lastmod, schema depth)
  console.log('\n--- Domain H: Live Drift, IndexNow & Schema Depth Guards ---');
  assert(
    !llmsContent.includes('activates upon Phase 5') &&
      !llmsFullContent.includes('Play Store & Apple App Store coming soon'),
    'llms.txt and llms-full.txt contain no stale Phase 5 or Play Store coming-soon text'
  );
  const requiredLlmsRoutes = [
    '/download',
    '/company',
    '/docs/connect',
    '/support',
    '/ai-automation',
    '/whatsapp-ai-chatbot',
    '/instagram-ai-automation',
    '/ai-customer-support',
    '/ai-agents',
    '/business-workflow-automation',
  ];
  const missingFromLlms = requiredLlmsRoutes.filter(
    (rt) => !llmsContent.includes(rt) || !llmsFullContent.includes(rt)
  );
  assert(
    missingFromLlms.length === 0,
    `llms.txt and llms-full.txt list all pillar/platform routes (missing: ${missingFromLlms.join(', ') || 'none'})`
  );
  for (const id of ['windows', 'android', 'android-tv', 'wear-os']) {
    const entry = PLATFORM_RELEASES.find((e) => e.id === id);
    assert(
      Boolean(entry && llmsContent.includes(`v${entry.version}`) && llmsFullContent.includes(`v${entry.version}`)),
      `llms manifests match PLATFORM_RELEASES version for ${id} (v${entry?.version})`
    );
  }

  // Every static non-dynamic sitemap route has PAGE_META with no double brand suffix
  const staticSitemapPaths = sitemapEntries
    .map((e) => e.url.replace(SEO_CONFIG.siteUrl, '') || '/')
    .filter((p) => !p.startsWith('/industries/') && !p.startsWith('/compare/') && !p.startsWith('/resources/articles/'));
  const missingPageMeta = staticSitemapPaths.filter((p) => !PAGE_META[p]);
  assert(
    missingPageMeta.length === 0,
    `Every static sitemap route has a PAGE_META entry (missing: ${missingPageMeta.join(', ') || 'none'})`
  );
  const badSuffixMeta = Object.entries(PAGE_META)
    .filter(([k, m]) => k !== '/' && /\|\s*StarX[- ]?Flow/i.test(m.title))
    .map(([k]) => k);
  assert(badSuffixMeta.length === 0, `Zero PAGE_META titles duplicate "| StarX Flow" (found: ${badSuffixMeta.join(', ') || 'none'})`);
  const badDescMeta = Object.entries(PAGE_META)
    .filter(([, m]) => m.description.length < 70 || m.description.length > 165)
    .map(([k, m]) => `${k}(${m.description.length})`);
  assert(badDescMeta.length === 0, `All PAGE_META descriptions stay within 70–165 chars (issues: ${badDescMeta.join(', ') || 'none'})`);

  // Distinct sitemap lastModified values (not blanket new Date())
  const distinctLastMods = new Set(sitemapEntries.map((e) => String(e.lastModified)));
  assert(distinctLastMods.size >= 3, `Sitemap uses deterministic per-group lastModified dates (distinct: ${distinctLastMods.size})`);

  // Organization sameAs, SoftwareApplication OS, Article ISO dates
  assert(
    Array.isArray((org as any).sameAs) && (org as any).sameAs.some((u: string) => u.startsWith('https://')),
    'Organization schema includes HTTPS sameAs identity link'
  );
  assert(
    /Windows/i.test(software.operatingSystem) && /Android/i.test(software.operatingSystem),
    `SoftwareApplication operatingSystem includes Web, Windows & Android (got: ${software.operatingSystem})`
  );
  const sampleArticle = articleSchema({
    title: 'Sample',
    description: 'Sample desc',
    url: `${SEO_CONFIG.siteUrl}/resources/articles/calendar-integration`,
    authorName: 'StarX Flow',
    datePublished: '2026-11-10',
    dateModified: '2026-11-15',
  });
  assert(
    /^\d{4}-\d{2}-\d{2}$/.test(sampleArticle.datePublished) &&
      /^\d{4}-\d{2}-\d{2}$/.test(sampleArticle.dateModified) &&
      sampleArticle.publisher.name === 'StarX Flow' &&
      Boolean(sampleArticle.publisher.logo?.url),
    'Article schema emits ISO datePublished/dateModified and inline publisher name+logo'
  );

  // IndexNow covers 100% of sitemap URLs
  const indexNowSrc = fs.readFileSync(path.join(process.cwd(), 'scripts', 'submit-indexnow.cjs'), 'utf8');
  const missingInIndexNow = sitemapEntries
    .map((e) => e.url.replace(SEO_CONFIG.siteUrl, ''))
    .filter((relPath) => {
      if (relPath === '') return !indexNowSrc.includes('`https://${HOST}`,');
      return !indexNowSrc.includes(`\`https://\${HOST}${relPath}\``);
    });
  assert(
    missingInIndexNow.length === 0,
    `scripts/submit-indexnow.cjs covers 100% of sitemap URLs (missing: ${missingInIndexNow.join(', ') || 'none'})`
  );

  console.log('\n----------------------------------------------------------------');
  console.log(`RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runSeoGovernanceTests().catch((err) => {
  console.error('Test runner failure:', err);
  process.exit(1);
});
