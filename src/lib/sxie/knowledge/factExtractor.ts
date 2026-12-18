import type { KnowledgeEntityType } from '@/lib/sxie/types';

export type ExtractedFactCategory =
  | 'hours'
  | 'pricing'
  | 'policy'
  | 'contact'
  | 'service'
  | 'location'
  | 'general';

export interface ExtractedFact {
  factKey: string;
  normalizedValue: string;
  rawSnippet: string;
  category: ExtractedFactCategory;
  confidence: number;
}

export interface ExtractedGraphCandidate {
  entityType: KnowledgeEntityType;
  name: string;
  slug: string;
  attributes: Record<string, unknown>;
}

const SENSITIVE_CONTENT_MARKERS = [
  /\[internal\s+only\]/i,
  /\[staff\s+only\]/i,
  /\[confidential\]/i,
  /internal\s+note\s*:/i,
  /do\s+not\s+share\s+with\s+customer/i,
  /private_waiver_secret/i,
];

const CROSS_LINGUAL_SYNONYMS: Array<[RegExp, string[]]> = [
  [/(?:precio|precios|cuesta|cuanto|cuánto|tarifa|tarif|preis|preise|kosten|kostet|combien|prezzo|quanto|कितना|कीमत|शुल्क)/iu, ['price', 'pricing', 'cost', 'fee', 'fees']],
  [/(?:seguimiento|nachsorge|suivi)/iu, ['follow-up', 'follow']],
  [/(?:consulta|cita|termin|rendez|visita|prenotare|beratung|परामर्श)/iu, ['consultation', 'visit', 'appointment']],
  [/(?:horario|horarios|horaires|öffnungszeiten|abierto|geöffnet|orari|कब)/iu, ['hours', 'open', 'schedule']],
  [/(?:cancelar|cancelación|reembolso|storno|erstattung|annulation|remboursement)/iu, ['cancel', 'cancellation', 'refund']],
];

/**
 * Expands multilingual customer query tokens with canonical English domain equivalents
 * so both RAG retrieval and knowledge conflict guards handle cross-lingual queries consistently.
 */
export function expandMultilingualQueryTokens(baseTokens: string[], rawQuery: string): string[] {
  const expanded = new Set(baseTokens);
  for (const [pattern, aliases] of CROSS_LINGUAL_SYNONYMS) {
    if (pattern.test(rawQuery)) {
      for (const alias of aliases) expanded.add(alias);
    }
  }
  return Array.from(expanded);
}

/**
 * Deterministic normalized slug generator for knowledge entities & fact keys.
 */
export function normalizeSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/**
 * Computes canonical SHA-256 hex digest over normalized document text (isomorphic pure TS).
 */
export function computeContentHash(content: string): string {
  const normalized = content.replace(/\r\n/g, '\n').replace(/\s+/g, ' ').trim();
  const bytes = new TextEncoder().encode(normalized);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H, (word) => word.toString(16).padStart(8, '0')).join('');
}

/**
 * Returns true if text or document metadata contains sensitive/internal markers
 * that must never be surfaced in external customer-facing RAG responses.
 */
export function isSensitiveInternalContent(text: string, title = ''): boolean {
  const combined = `${title}\n${text}`;
  return SENSITIVE_CONTENT_MARKERS.some((pattern) => pattern.test(combined));
}

/**
 * Deterministically extracts structured operational facts (hours, prices, policies,
 * contact channels) and entity candidates from raw business text.
 */
export function extractStructuredFacts(text: string, title = ''): {
  facts: ExtractedFact[];
  entities: ExtractedGraphCandidate[];
} {
  const facts: ExtractedFact[] = [];
  const entities: ExtractedGraphCandidate[] = [];
  const seenKeys = new Set<string>();
  const seenSlugs = new Set<string>();

  const pushFact = (fact: ExtractedFact) => {
    const sig = `${fact.factKey}::${fact.normalizedValue}`;
    if (!seenKeys.has(sig) && fact.normalizedValue.length > 0) {
      seenKeys.add(sig);
      facts.push(fact);
    }
  };

  const pushEntity = (candidate: ExtractedGraphCandidate) => {
    if (!candidate.slug) return;
    const sig = `${candidate.entityType}::${candidate.slug}`;
    if (!seenSlugs.has(sig)) {
      seenSlugs.add(sig);
      entities.push(candidate);
    }
  };

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lines) {
    // 1. Business Hours extraction
    const hoursMatch = line.match(
      /(?:open|hours|timing|timings|schedule|mon(?:day)?\s*[-–to]+\s*(?:fri|sat|sun)[a-z]*)\s*[:\-]?\s*([0-9]{1,2}(?::[0-9]{2})?\s*(?:am|pm)?\s*[-–to]+\s*[0-9]{1,2}(?::[0-9]{2})?\s*(?:am|pm)?)/i
    );
    if (hoursMatch?.[1]) {
      const normalizedHours = hoursMatch[1].toLowerCase().replace(/\s+/g, ' ').trim();
      pushFact({
        factKey: 'business.hours',
        normalizedValue: normalizedHours,
        rawSnippet: line.slice(0, 200),
        category: 'hours',
        confidence: 0.92,
      });
    }

    // 2. Pricing extraction per service or named item
    const priceMatch = line.match(
      /([A-Za-z][A-Za-z0-9\s/&+-]{2,48}?)\s*(?:costs?|price|pricing|fee|fees|starting\s+at|:|-|is)\s*([$₹€£]\s?[0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)/i
    );
    if (priceMatch?.[1] && priceMatch?.[2]) {
      const cleanedPromo = priceMatch[1]
        .replace(/\b(?:promotional|promo|legacy|old|special|discount|seasonal)\s+(?:price|pricing|rate|offer|fee|tariff)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      const cleanedServiceLabel = cleanedPromo
        .replace(/^(?:(?:a|an|the|our)\s+)+/i, '')
        .replace(/(?:\s+(?:fee|fees|price|pricing|rate|rates|cost|costs|charge|charges|tariff))+$/i, '')
        .trim();
      const cleanedService = cleanedServiceLabel || cleanedPromo || priceMatch[1];
      const itemSlug = normalizeSlug(cleanedService);
      const normalizedPrice = priceMatch[2].replace(/\s+/g, '');
      if (itemSlug) {
        pushFact({
          factKey: `pricing.${itemSlug}`,
          normalizedValue: normalizedPrice,
          rawSnippet: line.slice(0, 200),
          category: 'pricing',
          confidence: 0.9,
        });
        pushEntity({
          entityType: 'service',
          name: cleanedService.trim(),
          slug: itemSlug,
          attributes: { price: normalizedPrice },
        });
      }
    }

    // 3. Cancellation / Refund / Deposit policies
    const cancelMatch = line.match(
      /(?:cancell?ation|reschedul(?:e|ing))\s+(?:policy|window|notice)?\s*(?:is|requires|:|-)?\s*([0-9]+\s*(?:hours?|hrs?|days?|minutes?|mins?))/i
    );
    if (cancelMatch?.[1]) {
      pushFact({
        factKey: 'policy.cancellation_window',
        normalizedValue: cancelMatch[1].toLowerCase().replace(/\s+/g, ' ').trim(),
        rawSnippet: line.slice(0, 200),
        category: 'policy',
        confidence: 0.91,
      });
      pushEntity({
        entityType: 'policy',
        name: 'Cancellation Policy',
        slug: 'cancellation-policy',
        attributes: { window: cancelMatch[1].trim() },
      });
    }

    const refundMatch = line.match(
      /(no\s+refunds?|full\s+refund(?:\s+within\s+[0-9]+\s*(?:days?|hours?))?|partial\s+refund|refundable\s+deposit)/i
    );
    if (refundMatch?.[1]) {
      pushFact({
        factKey: 'policy.refund',
        normalizedValue: refundMatch[1].toLowerCase().replace(/\s+/g, ' ').trim(),
        rawSnippet: line.slice(0, 200),
        category: 'policy',
        confidence: 0.88,
      });
      pushEntity({
        entityType: 'policy',
        name: 'Refund Policy',
        slug: 'refund-policy',
        attributes: { summary: refundMatch[1].trim() },
      });
    }

    // 4. Service / Offering headings or bullet items
    const serviceLineMatch = line.match(/^(?:[-*•]\s*)?(?:Service|Treatment|Package|Plan)\s*[:\-]\s*([A-Za-z0-9\s/&+-]{3,60})/i);
    if (serviceLineMatch?.[1]) {
      const name = serviceLineMatch[1].trim();
      pushEntity({
        entityType: 'service',
        name,
        slug: normalizeSlug(name),
        attributes: {},
      });
    }

    // 5. Location / Branch lines
    const locationMatch = line.match(/^(?:Location|Address|Branch)\s*[:\-]\s*(.{5,120})/i);
    if (locationMatch?.[1]) {
      const address = locationMatch[1].trim();
      pushFact({
        factKey: 'location.address',
        normalizedValue: address.toLowerCase(),
        rawSnippet: line.slice(0, 200),
        category: 'location',
        confidence: 0.87,
      });
      pushEntity({
        entityType: 'location',
        name: address.slice(0, 60),
        slug: normalizeSlug(address.slice(0, 48)),
        attributes: { address },
      });
    }
  }

  // Document-level entity if title given
  if (title.trim()) {
    pushEntity({
      entityType: 'document',
      name: title.trim(),
      slug: normalizeSlug(title),
      attributes: { factCount: facts.length },
    });
  }

  return { facts, entities };
}
