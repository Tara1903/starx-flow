import {
  INDUSTRY_CATEGORIES,
  INDUSTRY_CATEGORIES_BY_ID,
  INDUSTRY_REGISTRY,
  INDUSTRY_BY_ID,
} from './registry';
import type {
  IndustryCategoryDefinition,
  IndustryDefinition,
  IndustrySearchHit,
  WorkspaceCustomIndustryRecord,
} from './types';

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(value: string): string[] {
  return normalize(value)
    .split(/[\s-]+/)
    .filter((t) => t.length >= 2);
}

/**
 * Bounded Levenshtein distance for reasonable typo tolerance (dentst -> dentist, garag -> garage, tution -> tuition).
 */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 3) return 4;

  const dp = new Array<number>(lb + 1);
  for (let j = 0; j <= lb; j++) dp[j] = j;

  for (let i = 1; i <= la; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= lb; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[lb];
}

function maxFuzzyErrors(tokenLen: number): number {
  if (tokenLen <= 3) return 0;
  if (tokenLen <= 6) return 1;
  return 2;
}

function scoreFieldMatch(queryNorm: string, queryTokens: string[], candidate: string): number {
  const candNorm = normalize(candidate);
  if (!candNorm) return 0;
  if (candNorm === queryNorm) return 100;
  if (candNorm.startsWith(queryNorm)) return 85;
  if (candNorm.includes(queryNorm)) return 72;
  if (candNorm.length >= 4 && (` ${queryNorm} `).includes(` ${candNorm} `)) return 62;

  const candTokens = tokenize(candNorm);
  if (queryTokens.length === 0 || candTokens.length === 0) return 0;

  let matchedTokens = 0;
  let totalScore = 0;

  for (const qt of queryTokens) {
    let bestForToken = 0;
    for (const ct of candTokens) {
      if (ct === qt) {
        bestForToken = Math.max(bestForToken, 65);
      } else if (ct.startsWith(qt) || qt.startsWith(ct)) {
        bestForToken = Math.max(bestForToken, 52);
      } else {
        const threshold = maxFuzzyErrors(Math.max(qt.length, ct.length));
        if (threshold > 0) {
          const dist = editDistance(qt, ct);
          if (dist <= threshold) {
            bestForToken = Math.max(bestForToken, dist === 1 ? 42 : 30);
          }
        }
      }
    }
    if (bestForToken > 0) {
      matchedTokens += 1;
      totalScore += bestForToken;
    }
  }

  if (matchedTokens === 0) return 0;
  const coverage = matchedTokens / queryTokens.length;
  if (queryTokens.length > 2 && coverage < 0.45) return 0;
  return Math.round(totalScore / queryTokens.length);
}

/**
 * Searches the entire centralized registry across canonical labels, alternative names,
 * aliases/abbreviations, legacy IDs, and parent categories with case-insensitive & typo-tolerant scoring.
 */
export function searchIndustries(
  query: string,
  options: { categoryId?: string; limit?: number } = {}
): IndustrySearchHit[] {
  const qNorm = normalize(query || '');
  const limit = options.limit ?? 40;
  const pool = options.categoryId
    ? INDUSTRY_REGISTRY.filter((ind) => ind.categoryId === options.categoryId)
    : INDUSTRY_REGISTRY;

  if (!qNorm) {
    return pool.slice(0, limit).map((industry) => ({
      industry,
      category: INDUSTRY_CATEGORIES_BY_ID[industry.categoryId],
      score: 100,
      matchReason: 'exact' as const,
    }));
  }

  const qTokens = tokenize(qNorm);
  const hits: IndustrySearchHit[] = [];

  for (const industry of pool) {
    const category = INDUSTRY_CATEGORIES_BY_ID[industry.categoryId];

    const labelScore = scoreFieldMatch(qNorm, qTokens, industry.label);
    const idScore = scoreFieldMatch(qNorm, qTokens, industry.id.replace(/-/g, ' '));
    const altScore = Math.max(0, ...industry.alternativeNames.map((a) => scoreFieldMatch(qNorm, qTokens, a)));
    const aliasScore = Math.max(0, ...industry.aliases.map((a) => scoreFieldMatch(qNorm, qTokens, a)));
    const legacyScore = Math.max(0, ...industry.legacyIds.map((l) => scoreFieldMatch(qNorm, qTokens, l)));
    const categoryScore = category ? Math.round(scoreFieldMatch(qNorm, qTokens, category.label) * 0.72) : 0;

    const best = Math.max(
      labelScore,
      idScore,
      Math.round(altScore * 0.96),
      Math.round(aliasScore * 0.94),
      Math.round(legacyScore * 0.9),
      categoryScore
    );

    if (best < 26) continue;

    let matchReason: IndustrySearchHit['matchReason'] = 'fuzzy';
    if (best >= 96) matchReason = 'exact';
    else if (labelScore >= 80) matchReason = 'prefix';
    else if (aliasScore >= best || altScore >= best) matchReason = 'alias';
    else if (categoryScore >= best && categoryScore > 0) matchReason = 'category';

    hits.push({
      industry,
      category,
      score: best,
      matchReason,
    });
  }

  hits.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.industry.label.localeCompare(b.industry.label);
  });

  return hits.slice(0, limit);
}

/**
 * Resolves any canonical ID, display label, legacy string, or alias into the authoritative preset, if matched.
 */
export function resolveCanonicalIndustry(input?: string | null): IndustryDefinition | null {
  if (!input || !input.trim()) return null;
  const trimmed = input.trim();

  if (INDUSTRY_BY_ID[trimmed]) {
    return INDUSTRY_BY_ID[trimmed];
  }

  const norm = normalize(trimmed);
  if (!norm) return null;

  for (const ind of INDUSTRY_REGISTRY) {
    if (ind.id === norm || normalize(ind.label) === norm) {
      return ind;
    }
    if (ind.legacyIds.some((l) => l.toLowerCase() === trimmed.toLowerCase() || normalize(l) === norm)) {
      return ind;
    }
    if (ind.alternativeNames.some((a) => normalize(a) === norm)) {
      return ind;
    }
  }

  for (const ind of INDUSTRY_REGISTRY) {
    if (ind.aliases.some((a) => normalize(a) === norm)) {
      return ind;
    }
  }

  return null;
}

/**
 * Infers the closest parent category ID from a custom business name + description when the user omits one.
 */
export function inferParentCategoryId(text: string): string {
  const norm = normalize(text);
  if (!norm) return 'other';

  // First check direct industry search across the registry
  const hits = searchIndustries(text, { limit: 3 });
  if (hits.length > 0 && hits[0].score >= 42) {
    return hits[0].industry.categoryId;
  }

  // Fallback category-level search
  let bestCat: IndustryCategoryDefinition | null = null;
  let bestScore = 0;
  const tokens = tokenize(norm);

  for (const cat of INDUSTRY_CATEGORIES) {
    const sc = Math.max(
      scoreFieldMatch(norm, tokens, cat.label),
      Math.round(scoreFieldMatch(norm, tokens, cat.description) * 0.85)
    );
    if (sc > bestScore) {
      bestScore = sc;
      bestCat = cat;
    }
  }

  return bestCat && bestScore >= 28 ? bestCat.id : 'other';
}

/**
 * Detects similar existing global presets or workspace custom types before custom creation
 * without preventing custom creation.
 */
export function findPotentialIndustryMatches(
  candidateName: string,
  workspaceCustomIndustries: WorkspaceCustomIndustryRecord[] = []
): {
  exactCustomDuplicate: WorkspaceCustomIndustryRecord | null;
  similarPresets: IndustryDefinition[];
} {
  const norm = normalize(candidateName);
  const exactCustomDuplicate =
    workspaceCustomIndustries.find(
      (c) => normalize(c.name) === norm || c.slug.toLowerCase() === candidateName.trim().toLowerCase()
    ) || null;

  const hits = searchIndustries(candidateName, { limit: 4 }).filter((h) => h.score >= 52);

  return {
    exactCustomDuplicate,
    similarPresets: hits.map((h) => h.industry),
  };
}

/**
 * Human-readable label for stored raw business_type / industryId across UI & Admin displays.
 */
export function formatIndustryDisplayLabel(
  rawValue?: string | null,
  customIndustries: WorkspaceCustomIndustryRecord[] = []
): {
  label: string;
  categoryLabel: string;
  isCustom: boolean;
  isCanonical: boolean;
  canonicalId?: string;
} {
  if (!rawValue || !rawValue.trim()) {
    return {
      label: 'General Business',
      categoryLabel: 'Other',
      isCustom: false,
      isCanonical: true,
      canonicalId: 'general-business',
    };
  }

  const trimmed = rawValue.trim();
  const customMatch = customIndustries.find(
    (c) => c.id === trimmed || `custom:${c.id}` === trimmed || c.slug === trimmed || c.name.toLowerCase() === trimmed.toLowerCase()
  );
  if (customMatch) {
    const cat = INDUSTRY_CATEGORIES_BY_ID[customMatch.parentCategoryId];
    return {
      label: customMatch.name,
      categoryLabel: cat?.label || 'Other',
      isCustom: true,
      isCanonical: false,
    };
  }

  const canonical = resolveCanonicalIndustry(trimmed);
  if (canonical) {
    const cat = INDUSTRY_CATEGORIES_BY_ID[canonical.categoryId];
    return {
      label: canonical.label,
      categoryLabel: cat?.label || 'Other',
      isCustom: false,
      isCanonical: true,
      canonicalId: canonical.id,
    };
  }

  return {
    label: trimmed,
    categoryLabel: 'Custom',
    isCustom: true,
    isCanonical: false,
  };
}
