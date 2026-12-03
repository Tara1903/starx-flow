export const STANDARD_META_WINDOW_MS = 24 * 60 * 60 * 1000;
export const HUMAN_AGENT_META_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export interface MetaMessagingWindowStatus {
  isOpen: boolean;
  lastInboundAt: string | null;
  expiresAt: string | null;
  remainingMinutes: number;
  humanAgentEligible: boolean;
  humanAgentExpiresAt: string | null;
  humanAgentRemainingHours: number;
  requiresHumanAgent: boolean;
  windowClosed: boolean;
}

export function computeMetaMessagingWindowStatus(params: {
  lastInboundMs?: number | null;
  windowExpiresMs?: number | null;
  nowMs?: number;
}): MetaMessagingWindowStatus {
  const nowMs = params.nowMs ?? Date.now();

  let lastInboundMs =
    typeof params.lastInboundMs === 'number' && Number.isFinite(params.lastInboundMs)
      ? params.lastInboundMs
      : null;

  let expiresMs =
    typeof params.windowExpiresMs === 'number' && Number.isFinite(params.windowExpiresMs)
      ? params.windowExpiresMs
      : null;

  if (lastInboundMs === null && expiresMs !== null) {
    lastInboundMs = expiresMs - STANDARD_META_WINDOW_MS;
  }
  if (expiresMs === null && lastInboundMs !== null) {
    expiresMs = lastInboundMs + STANDARD_META_WINDOW_MS;
  }

  if (lastInboundMs === null || expiresMs === null) {
    return {
      isOpen: false,
      lastInboundAt: null,
      expiresAt: null,
      remainingMinutes: 0,
      humanAgentEligible: false,
      humanAgentExpiresAt: null,
      humanAgentRemainingHours: 0,
      requiresHumanAgent: false,
      windowClosed: true,
    };
  }

  const isOpen = expiresMs > nowMs;
  const remainingMinutes = isOpen ? Math.max(1, Math.round((expiresMs - nowMs) / 60000)) : 0;

  const humanAgentExpiresMs = lastInboundMs + HUMAN_AGENT_META_WINDOW_MS;
  const humanAgentEligible = !isOpen && humanAgentExpiresMs > nowMs;
  const humanAgentRemainingHours = humanAgentEligible
    ? Math.max(1, Math.round((humanAgentExpiresMs - nowMs) / (60 * 60 * 1000)))
    : 0;

  return {
    isOpen,
    lastInboundAt: new Date(lastInboundMs).toISOString(),
    expiresAt: new Date(expiresMs).toISOString(),
    remainingMinutes,
    humanAgentEligible,
    humanAgentExpiresAt: new Date(humanAgentExpiresMs).toISOString(),
    humanAgentRemainingHours,
    requiresHumanAgent: humanAgentEligible,
    windowClosed: !isOpen && !humanAgentEligible,
  };
}

/**
 * Strips synthetic handle prefixes (e.g. `@fb_`, `@ig_`) from stored Meta sender identifiers
 * so Graph API sends and `customer_channel_windows` lookups match raw PSIDs / IGSIDs.
 */
export function normalizeMetaRecipientId(channel: string, rawId?: string | null): string | null {
  if (!rawId) return null;
  const trimmed = String(rawId).trim();
  if (!trimmed) return null;
  const lower = channel.toLowerCase();
  if (lower === 'messenger') return trimmed.replace(/^@?fb_/i, '');
  if (lower === 'instagram') return trimmed.replace(/^@?ig_/i, '');
  return trimmed;
}
