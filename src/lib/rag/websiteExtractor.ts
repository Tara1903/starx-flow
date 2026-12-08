/**
 * StarX Flow — Website Knowledge Extractor (SSRF-Safe Bounded Crawler)
 * Extracts structured, reviewable business knowledge drafts from a public business
 * website URL using existing DocumentParser SSRF checks (private IP/DNS/redirect blocks).
 * Never mutates the knowledge base automatically during preview; requires explicit customer review.
 */

import { DocumentParser } from './documentParser';

export type ExtractedDraftCategory =
  | 'overview'
  | 'services'
  | 'pricing'
  | 'faqs'
  | 'policies'
  | 'hours'
  | 'contact'
  | 'page';

export interface ExtractedWebsiteDraft {
  id: string;
  category: ExtractedDraftCategory;
  title: string;
  documentType: 'text' | 'faq' | 'url';
  sourceUrl: string;
  content: string;
  charCount: number;
  selectedByDefault: boolean;
}

export interface WebsiteProfileHints {
  businessName?: string;
  description?: string;
  contactEmail?: string;
  contactPhone?: string;
  faqs: Array<{ question: string; answer: string }>;
  services: Array<{ name: string; description?: string; priceEur?: number; durationMinutes: number }>;
}

export interface WebsiteExtractionPreview {
  rootUrl: string;
  pagesScanned: Array<{ url: string; title: string; status: 'ok' | 'skipped' | 'error'; charCount: number; note?: string }>;
  drafts: ExtractedWebsiteDraft[];
  profileHints: WebsiteProfileHints;
  warnings: string[];
  extractedAt: string;
}

const EXCLUDED_PATH_RE =
  /\/(?:wp-admin|wp-login|admin|login|signin|signup|register|cart|checkout|account|privacy-policy-cookie|cdn-cgi)\b|\.(?:jpg|jpeg|png|gif|webp|svg|pdf|zip|mp4|mp3|css|js|xml|ico)$/i;

const PRIORITY_LINK_RE =
  /(about|service|pricing|price|menu|treatment|course|package|faq|help|support|policy|policies|terms|cancel|refund|contact|hour|booking|schedule|team)/i;

export function normalizeTargetWebsiteUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) throw new Error('Website URL is required.');
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const parsed = new URL(withScheme);
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Only HTTP and HTTPS website URLs are supported.');
  }
  parsed.hash = '';
  return parsed.toString();
}

function stripTagsClean(htmlFragment: string): string {
  return htmlFragment
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
    .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, ' ')
    .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ')
    .replace(/<(?:br|p|div|li|tr|h[1-6]|dt|dd|section|article)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractMetaDescription(html: string): string | undefined {
  const match =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{10,400})["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']{10,400})["'][^>]+name=["']description["']/i) ||
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']{10,400})["']/i);
  return match ? stripTagsClean(match[1]) : undefined;
}

function extractJsonLdSignals(html: string): {
  name?: string;
  description?: string;
  telephone?: string;
  email?: string;
  address?: string;
  openingHours?: string[];
  faqs: Array<{ question: string; answer: string }>;
} {
  const faqs: Array<{ question: string; answer: string }> = [];
  const openingHours: string[] = [];
  let name: string | undefined;
  let description: string | undefined;
  let telephone: string | undefined;
  let email: string | undefined;
  let address: string | undefined;

  const scriptRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = scriptRe.exec(html)) !== null) {
    try {
      const rawJson = m[1].trim();
      if (!rawJson || rawJson.length > 100_000) continue;
      const parsed = JSON.parse(rawJson);
      const nodes = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed['@graph'])
          ? parsed['@graph']
          : [parsed];

      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        if (!name && typeof node.name === 'string' && node.name.length < 120) name = node.name.trim();
        if (!description && typeof node.description === 'string') description = node.description.trim().slice(0, 400);
        if (!telephone && typeof node.telephone === 'string') telephone = node.telephone.trim().slice(0, 40);
        if (!email && typeof node.email === 'string') email = node.email.trim().slice(0, 120);
        if (!address && node.address) {
          if (typeof node.address === 'string') address = node.address.trim();
          else if (typeof node.address === 'object') {
            address = [node.address.streetAddress, node.address.addressLocality, node.address.postalCode, node.address.addressCountry]
              .filter(Boolean)
              .join(', ');
          }
        }
        if (typeof node.openingHours === 'string') openingHours.push(node.openingHours);
        else if (Array.isArray(node.openingHours)) {
          for (const h of node.openingHours) if (typeof h === 'string') openingHours.push(h);
        }

        if (node['@type'] === 'FAQPage' && Array.isArray(node.mainEntity)) {
          for (const q of node.mainEntity.slice(0, 12)) {
            const question = typeof q?.name === 'string' ? q.name.trim() : '';
            const answer = typeof q?.acceptedAnswer?.text === 'string' ? stripTagsClean(q.acceptedAnswer.text) : '';
            if (question.length >= 6 && answer.length >= 8) {
              faqs.push({ question: question.slice(0, 300), answer: answer.slice(0, 1000) });
            }
          }
        }
      }
    } catch {
      // Malformed JSON-LD skipped cleanly
    }
  }

  return { name, description, telephone, email, address, openingHours, faqs };
}

function extractSameOriginLinks(html: string, baseUrl: string, limit = 12): string[] {
  const base = new URL(baseUrl);
  const scored: Array<{ url: string; priority: number }> = [];
  const seen = new Set<string>([base.pathname.replace(/\/$/, '') || '/']);
  const hrefRe = /<a\b[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = hrefRe.exec(html)) !== null) {
    const rawHref = m[1].trim();
    if (!rawHref || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:') || rawHref.startsWith('javascript:')) {
      continue;
    }
    try {
      const resolved = new URL(rawHref, baseUrl);
      if (resolved.origin !== base.origin) continue;
      if (EXCLUDED_PATH_RE.test(resolved.pathname)) continue;
      resolved.hash = '';
      resolved.search = '';
      const normPath = resolved.pathname.replace(/\/$/, '') || '/';
      if (seen.has(normPath)) continue;
      seen.add(normPath);

      const anchorText = stripTagsClean(m[2]);
      const combined = `${normPath} ${anchorText}`;
      const priority = PRIORITY_LINK_RE.test(combined) ? 10 : normPath.split('/').length <= 2 ? 2 : 1;
      scored.push({ url: resolved.toString(), priority });
    } catch {
      // Ignore malformed relative href
    }
  }
  return scored
    .sort((a, b) => b.priority - a.priority)
    .slice(0, limit)
    .map((s) => s.url);
}

function classifyPageCategory(url: string, title: string): ExtractedDraftCategory {
  const hay = `${url} ${title}`.toLowerCase();
  if (/(faq|frequently|help|questions)/i.test(hay)) return 'faqs';
  if (/(pricing|price|rates|plans|fees|packages)/i.test(hay)) return 'pricing';
  if (/(policy|policies|terms|cancellation|refund|booking-rules)/i.test(hay)) return 'policies';
  if (/(hours|schedule|opening|location|contact)/i.test(hay)) return 'contact';
  if (/(service|services|menu|treatments|courses|solutions)/i.test(hay)) return 'services';
  return 'page';
}

function extractInlineFaqsFromHtml(html: string): Array<{ question: string; answer: string }> {
  const results: Array<{ question: string; answer: string }> = [];
  const detailsRe = /<details\b[^>]*>[\s\S]*?<summary\b[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi;
  let m: RegExpExecArray | null;
  while ((m = detailsRe.exec(html)) !== null && results.length < 10) {
    const q = stripTagsClean(m[1]).slice(0, 260);
    const a = stripTagsClean(m[2]).slice(0, 900);
    if (q.length >= 6 && a.length >= 10) {
      results.push({ question: q, answer: a });
    }
  }
  return results;
}

function extractMainReadableText(html: string): string {
  const cleanedHtml = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
    .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, ' ')
    .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ')
    .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, ' ');
  return stripTagsClean(cleanedHtml);
}

export class WebsiteKnowledgeExtractor {
  /**
   * Crawls a bounded set of public pages from the provided website URL
   * and returns structured drafts for customer review before KB ingestion.
   */
  static async extractPreview(params: {
    url: string;
    maxPages?: number;
    fetcher?: (url: string) => Promise<{ finalUrl: string; hostname: string; html: string; text: string; title: string }>;
  }): Promise<WebsiteExtractionPreview> {
    const normalizedRoot = normalizeTargetWebsiteUrl(params.url);
    const maxPages = Math.min(8, Math.max(1, params.maxPages ?? 5));
    const fetcher = params.fetcher || ((target: string) => DocumentParser.fetchSafePublicHtml(target, 7000));

    const warnings: string[] = [];
    const pagesScanned: WebsiteExtractionPreview['pagesScanned'] = [];
    const drafts: ExtractedWebsiteDraft[] = [];
    const allFaqs: Array<{ question: string; answer: string }> = [];
    const profileHints: WebsiteProfileHints = { faqs: [], services: [] };

    const rootFetch = await fetcher(normalizedRoot);
    const rootFinalUrl = rootFetch.finalUrl || normalizedRoot;
    const rootJsonLd = extractJsonLdSignals(rootFetch.html);
    const rootMetaDesc = extractMetaDescription(rootFetch.html);
    const rootBody = extractMainReadableText(rootFetch.html);

    if (rootBody.length < 180) {
      warnings.push(
        'The landing page returned very little static text (it may be client-rendered JavaScript or protected). Review extracted drafts carefully or paste key details manually.'
      );
    }

    const emailMatch = rootFetch.text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    const phoneMatch = rootFetch.text.match(/(?:\+?\d[\d\s().-]{7,18}\d)/);

    profileHints.businessName = rootJsonLd.name || rootFetch.title;
    profileHints.description = rootJsonLd.description || rootMetaDesc;
    profileHints.contactEmail = rootJsonLd.email || emailMatch?.[0];
    profileHints.contactPhone = rootJsonLd.telephone || phoneMatch?.[0];
    allFaqs.push(...rootJsonLd.faqs, ...extractInlineFaqsFromHtml(rootFetch.html));

    pagesScanned.push({
      url: rootFinalUrl,
      title: rootFetch.title,
      status: rootBody.length >= 60 ? 'ok' : 'skipped',
      charCount: rootBody.length,
      note: rootBody.length < 60 ? 'Insufficient static body content' : undefined,
    });

    if (rootBody.length >= 60) {
      const overviewContent = [
        rootMetaDesc ? `Summary: ${rootMetaDesc}` : '',
        rootBody.slice(0, 6000),
      ]
        .filter(Boolean)
        .join('\n\n');

      drafts.push({
        id: 'draft-overview',
        category: 'overview',
        title: `${rootFetch.title || rootFetch.hostname} — Website Overview`,
        documentType: 'url',
        sourceUrl: rootFinalUrl,
        content: overviewContent,
        charCount: overviewContent.length,
        selectedByDefault: true,
      });
    }

    if (rootJsonLd.address || (rootJsonLd.openingHours?.length ?? 0) > 0 || profileHints.contactEmail || profileHints.contactPhone) {
      const contactLines = [
        profileHints.businessName ? `Business: ${profileHints.businessName}` : '',
        rootJsonLd.address ? `Address: ${rootJsonLd.address}` : '',
        profileHints.contactPhone ? `Phone: ${profileHints.contactPhone}` : '',
        profileHints.contactEmail ? `Email: ${profileHints.contactEmail}` : '',
        rootJsonLd.openingHours && rootJsonLd.openingHours.length > 0 ? `Hours: ${rootJsonLd.openingHours.join('; ')}` : '',
      ].filter(Boolean);
      const contactText = contactLines.join('\n');
      if (contactText.length >= 25) {
        drafts.push({
          id: 'draft-contact-hours',
          category: 'contact',
          title: 'Extracted Contact Details & Hours',
          documentType: 'text',
          sourceUrl: rootFinalUrl,
          content: contactText,
          charCount: contactText.length,
          selectedByDefault: true,
        });
      }
    }

    // Discover & crawl top relevant subpages on the same origin safely
    const candidateLinks = maxPages > 1 ? extractSameOriginLinks(rootFetch.html, rootFinalUrl, maxPages - 1) : [];
    for (let i = 0; i < candidateLinks.length; i++) {
      const linkUrl = candidateLinks[i];
      try {
        const subFetch = await fetcher(linkUrl);
        const subBody = extractMainReadableText(subFetch.html);
        const subJsonLd = extractJsonLdSignals(subFetch.html);
        allFaqs.push(...subJsonLd.faqs, ...extractInlineFaqsFromHtml(subFetch.html));

        if (subBody.length < 80) {
          pagesScanned.push({
            url: subFetch.finalUrl || linkUrl,
            title: subFetch.title,
            status: 'skipped',
            charCount: subBody.length,
            note: 'Minimal readable text',
          });
          continue;
        }

        const cat = classifyPageCategory(subFetch.finalUrl || linkUrl, subFetch.title);
        const snippet = subBody.slice(0, 6000);
        pagesScanned.push({
          url: subFetch.finalUrl || linkUrl,
          title: subFetch.title,
          status: 'ok',
          charCount: snippet.length,
        });

        drafts.push({
          id: `draft-page-${i + 1}`,
          category: cat,
          title: subFetch.title || `${cat.toUpperCase()} — ${new URL(linkUrl).pathname}`,
          documentType: 'url',
          sourceUrl: subFetch.finalUrl || linkUrl,
          content: snippet,
          charCount: snippet.length,
          selectedByDefault: cat !== 'page' || drafts.length < 4,
        });
      } catch (err: any) {
        pagesScanned.push({
          url: linkUrl,
          title: linkUrl,
          status: 'error',
          charCount: 0,
          note: String(err?.message || 'Fetch error').slice(0, 120),
        });
      }
    }

    // Deduplicate extracted FAQs into one clean reviewable FAQ draft + profileHints.faqs
    const uniqueFaqs = Array.from(
      new Map(allFaqs.map((f) => [f.question.toLowerCase(), f])).values()
    ).slice(0, 15);
    profileHints.faqs = uniqueFaqs;

    if (uniqueFaqs.length > 0) {
      const faqText = uniqueFaqs.map((f) => `Q: ${f.question}\nA: ${f.answer}`).join('\n\n');
      drafts.push({
        id: 'draft-faqs',
        category: 'faqs',
        title: `Extracted FAQs (${uniqueFaqs.length} Q&As)`,
        documentType: 'faq',
        sourceUrl: rootFinalUrl,
        content: faqText,
        charCount: faqText.length,
        selectedByDefault: true,
      });
    }

    if (drafts.length === 0) {
      warnings.push('No substantial public text could be extracted automatically from this URL.');
    }

    return {
      rootUrl: rootFinalUrl,
      pagesScanned,
      drafts,
      profileHints,
      warnings,
      extractedAt: new Date().toISOString(),
    };
  }
}
