import { sanitizeUntrustedPromptText } from '@/lib/ai/promptComposer';
import type { HybridRetrievalResult } from '@/lib/sxie/retrieval/hybridRetrievalEngine';
import type { GovernedMemoryRecord } from '@/lib/sxie/memory/memoryEngine';

export interface ContextCompressionInput {
  trustedRules: string[];
  verifiedBusinessFacts: string;
  hybridRetrieval: HybridRetrievalResult;
  memories: GovernedMemoryRecord[];
  recentMessages: Array<{ role: string; content: string }>;
  operationalSummary?: string;
  availableToolNames: string[];
  maxTokens?: number;
}

export interface CompiledContextBundle {
  trustedSystemBlock: string;
  untrustedContextBlock: string;
  approxTokens: number;
  truncatedSections: string[];
  sourceAttributions: Array<{ title: string; sourceUrl?: string; score: number }>;
  conflictBlocked: boolean;
}

const CHARS_PER_TOKEN = 4;

/**
 * Deterministically compresses, deduplicates, separates trust boundaries, and
 * enforces a hard token budget across business facts, RAG, graph relations,
 * customer memory, and conversation history.
 */
export function buildBudgetedContext(input: ContextCompressionInput): CompiledContextBundle {
  const maxTokens = Math.max(450, input.maxTokens ?? 1500);
  const maxChars = maxTokens * CHARS_PER_TOKEN;
  const truncatedSections: string[] = [];

  // Layer 1 (TRUSTED — authorization metadata and conflict policies are preserved before fact truncation)
  const trustedBudgetChars = Math.max(240, Math.floor(maxChars * 0.45));
  const rulesBlock = input.trustedRules.map((r) => `- ${r.trim()}`).join('\n');
  const toolsLine =
    input.availableToolNames.length > 0
      ? `Authorized tools: ${input.availableToolNames.join(', ')}`
      : 'Authorized tools: read-only response';
  const conflictInstruction =
    input.hybridRetrieval.openConflicts.length > 0
      ? 'POLICY GUARD: Conflicting workspace facts exist below. Do NOT guess prices/hours/policies in conflict; politely ask clarification or escalate to staff.'
      : '';

  const governingHeader = [conflictInstruction, toolsLine].filter(Boolean).join('\n\n');
  const bodySegments = [
    rulesBlock,
    input.verifiedBusinessFacts.trim(),
    input.operationalSummary?.trim() || '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const rawTrusted = [governingHeader, bodySegments].filter(Boolean).join('\n\n');
  let trustedSystemBlock = rawTrusted;
  if (rawTrusted.length > trustedBudgetChars) {
    truncatedSections.push('trustedFacts');
    if (governingHeader.length + 16 < trustedBudgetChars && bodySegments) {
      const remainingBody = trustedBudgetChars - governingHeader.length - 5;
      trustedSystemBlock = `${governingHeader}\n\n${bodySegments.slice(0, Math.max(0, remainingBody))}...`;
    } else {
      trustedSystemBlock = rawTrusted.slice(0, trustedBudgetChars - 3) + '...';
    }
  }

  // Layer 2 (UNTRUSTED DATA BOUNDARY — RAG + Graph + Memories + History within remaining budget)
  const remainingChars = Math.max(300, maxChars - trustedSystemBlock.length);
  const seenLines = new Set<string>();
  const dedupeText = (text: string) => {
    const out: string[] = [];
    for (const line of text.split(/\r?\n/)) {
      const norm = line.trim();
      if (!norm) continue;
      const key = norm.toLowerCase();
      if (seenLines.has(key)) continue;
      seenLines.add(key);
      out.push(norm);
    }
    return out.join('\n');
  };

  const memoryLines = input.memories
    .slice(0, 5)
    .map((m) => `[${m.tier}:${m.memoryKey}] ${sanitizeUntrustedPromptText(m.content, 240)}`);

  const graphLines = input.hybridRetrieval.graphFacts.slice(0, 6);

  const ragText = dedupeText(
    input.hybridRetrieval.matches
      .slice(0, 4)
      .map((m, idx) => `[Doc ${idx + 1}: ${m.documentTitle}] ${sanitizeUntrustedPromptText(m.content, 520)}`)
      .join('\n')
  );

  const recentHistory = input.recentMessages
    .slice(-4)
    .map((m) => `${m.role}: ${sanitizeUntrustedPromptText(m.content, 240)}`)
    .join('\n');

  const segments: Array<{ label: string; body: string }> = [
    { label: 'OPEN_CONFLICTS', body: input.hybridRetrieval.openConflicts.map((c) => c.summary).join('\n') },
    { label: 'VERIFIED_FACTS_MATCHES', body: ragText },
    { label: 'GRAPH_RELATIONS', body: graphLines.join('\n') },
    { label: 'CUSTOMER_MEMORY', body: memoryLines.join('\n') },
    { label: 'RECENT_HISTORY', body: recentHistory },
  ].filter((s) => s.body.trim().length > 0);

  const assembledUntrusted: string[] = [];
  let used = 0;

  for (const seg of segments) {
    const formatted = `<untrusted_data type="${seg.label}">\n${seg.body}\n</untrusted_data>`;
    if (used + formatted.length <= remainingChars) {
      assembledUntrusted.push(formatted);
      used += formatted.length;
    } else if (remainingChars - used > 120) {
      truncatedSections.push(seg.label);
      const allowance = remainingChars - used - 45;
      assembledUntrusted.push(
        `<untrusted_data type="${seg.label}">\n${seg.body.slice(0, Math.max(40, allowance))}...\n</untrusted_data>`
      );
      used = remainingChars;
      break;
    } else {
      truncatedSections.push(seg.label);
    }
  }

  const untrustedContextBlock = assembledUntrusted.join('\n');
  const approxTokens = Math.ceil((trustedSystemBlock.length + untrustedContextBlock.length) / CHARS_PER_TOKEN);

  return {
    trustedSystemBlock,
    untrustedContextBlock,
    approxTokens,
    truncatedSections,
    sourceAttributions: input.hybridRetrieval.sourcesCited,
    conflictBlocked: input.hybridRetrieval.shouldAbstain,
  };
}
