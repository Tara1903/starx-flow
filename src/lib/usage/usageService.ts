/**
 * StarX-Flow Central Usage Metering & Billing Entitlement Service
 * Tracks billable usage events, enforces plan quotas, and provides idempotent accounting.
 */

import { createHash } from 'node:crypto';
import {
  UsageMetricType,
  UsageEvent,
  UsageRecordResult,
  PlanConfig,
  EntitlementCheckResult,
  MonthlyUsageSummary,
} from './types';
import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { CANONICAL_PLANS, normalizePlanId, type PaidPlanTier } from '../plans';
import { isValidUuid } from '../crm/organizationHelper';
import { resolveBillingOrganizationId } from '../entitlements/enforceEntitlement';

export const CONFIGURABLE_PLANS: Record<string, PlanConfig> = {
  free: {
    id: 'free',
    name: CANONICAL_PLANS.free.name,
    priceEur: CANONICAL_PLANS.free.price,
    status: 'active',
    limits: {
      ai_conversations: CANONICAL_PLANS.free.limits.ai_conversations,
      ai_requests: CANONICAL_PLANS.free.limits.ai_requests,
      ai_tokens: CANONICAL_PLANS.free.limits.ai_tokens,
      whatsapp_messages: CANONICAL_PLANS.free.limits.whatsapp_messages,
      email_messages: CANONICAL_PLANS.free.limits.email_messages,
      instagram_messages: CANONICAL_PLANS.free.limits.instagram_messages,
      messenger_messages: CANONICAL_PLANS.free.limits.messenger_messages,
      web_chat_messages: CANONICAL_PLANS.free.limits.web_chat_messages,
      receptionist_jobs: CANONICAL_PLANS.free.limits.receptionist_jobs,
      voice_minutes: CANONICAL_PLANS.free.limits.voice_minutes,
      knowledge_ingestion_mb: CANONICAL_PLANS.free.limits.knowledge_ingestion_mb,
      workflow_executions: CANONICAL_PLANS.free.limits.workflow_executions,
      lead_finder_searches: CANONICAL_PLANS.free.limits.lead_finder_searches,
    },
  },
  single_platform: {
    id: 'single_platform',
    name: CANONICAL_PLANS.single_platform.name,
    priceEur: CANONICAL_PLANS.single_platform.price,
    status: 'active',
    limits: {
      ai_conversations: CANONICAL_PLANS.single_platform.limits.ai_conversations,
      ai_requests: CANONICAL_PLANS.single_platform.limits.ai_requests,
      ai_tokens: CANONICAL_PLANS.single_platform.limits.ai_tokens,
      whatsapp_messages: CANONICAL_PLANS.single_platform.limits.whatsapp_messages,
      email_messages: CANONICAL_PLANS.single_platform.limits.email_messages,
      instagram_messages: CANONICAL_PLANS.single_platform.limits.instagram_messages,
      messenger_messages: CANONICAL_PLANS.single_platform.limits.messenger_messages,
      web_chat_messages: CANONICAL_PLANS.single_platform.limits.web_chat_messages,
      receptionist_jobs: CANONICAL_PLANS.single_platform.limits.receptionist_jobs,
      voice_minutes: CANONICAL_PLANS.single_platform.limits.voice_minutes,
      knowledge_ingestion_mb: CANONICAL_PLANS.single_platform.limits.knowledge_ingestion_mb,
      workflow_executions: CANONICAL_PLANS.single_platform.limits.workflow_executions,
      lead_finder_searches: CANONICAL_PLANS.single_platform.limits.lead_finder_searches,
    },
  },
  starter: {
    id: 'starter',
    name: CANONICAL_PLANS.starter.name,
    priceEur: CANONICAL_PLANS.starter.price,
    status: 'active',
    limits: {
      ai_conversations: CANONICAL_PLANS.starter.limits.ai_conversations,
      ai_requests: CANONICAL_PLANS.starter.limits.ai_requests,
      ai_tokens: CANONICAL_PLANS.starter.limits.ai_tokens,
      whatsapp_messages: CANONICAL_PLANS.starter.limits.whatsapp_messages,
      email_messages: CANONICAL_PLANS.starter.limits.email_messages,
      instagram_messages: CANONICAL_PLANS.starter.limits.instagram_messages,
      messenger_messages: CANONICAL_PLANS.starter.limits.messenger_messages,
      web_chat_messages: CANONICAL_PLANS.starter.limits.web_chat_messages,
      receptionist_jobs: CANONICAL_PLANS.starter.limits.receptionist_jobs,
      voice_minutes: CANONICAL_PLANS.starter.limits.voice_minutes,
      knowledge_ingestion_mb: CANONICAL_PLANS.starter.limits.knowledge_ingestion_mb,
      workflow_executions: CANONICAL_PLANS.starter.limits.workflow_executions,
      lead_finder_searches: CANONICAL_PLANS.starter.limits.lead_finder_searches,
    },
  },
  growth: {
    id: 'growth',
    name: CANONICAL_PLANS.growth.name,
    priceEur: CANONICAL_PLANS.growth.price,
    status: 'active',
    limits: {
      ai_conversations: CANONICAL_PLANS.growth.limits.ai_conversations,
      ai_requests: CANONICAL_PLANS.growth.limits.ai_requests,
      ai_tokens: CANONICAL_PLANS.growth.limits.ai_tokens,
      whatsapp_messages: CANONICAL_PLANS.growth.limits.whatsapp_messages,
      email_messages: CANONICAL_PLANS.growth.limits.email_messages,
      instagram_messages: CANONICAL_PLANS.growth.limits.instagram_messages,
      messenger_messages: CANONICAL_PLANS.growth.limits.messenger_messages,
      web_chat_messages: CANONICAL_PLANS.growth.limits.web_chat_messages,
      receptionist_jobs: CANONICAL_PLANS.growth.limits.receptionist_jobs,
      voice_minutes: CANONICAL_PLANS.growth.limits.voice_minutes,
      knowledge_ingestion_mb: CANONICAL_PLANS.growth.limits.knowledge_ingestion_mb,
      workflow_executions: CANONICAL_PLANS.growth.limits.workflow_executions,
      lead_finder_searches: CANONICAL_PLANS.growth.limits.lead_finder_searches,
    },
  },
  pro: {
    id: 'pro',
    name: CANONICAL_PLANS.pro.name,
    priceEur: CANONICAL_PLANS.pro.price,
    status: 'active',
    limits: {
      ai_conversations: CANONICAL_PLANS.pro.limits.ai_conversations,
      ai_requests: CANONICAL_PLANS.pro.limits.ai_requests,
      ai_tokens: CANONICAL_PLANS.pro.limits.ai_tokens,
      whatsapp_messages: CANONICAL_PLANS.pro.limits.whatsapp_messages,
      email_messages: CANONICAL_PLANS.pro.limits.email_messages,
      instagram_messages: CANONICAL_PLANS.pro.limits.instagram_messages,
      messenger_messages: CANONICAL_PLANS.pro.limits.messenger_messages,
      web_chat_messages: CANONICAL_PLANS.pro.limits.web_chat_messages,
      receptionist_jobs: CANONICAL_PLANS.pro.limits.receptionist_jobs,
      voice_minutes: CANONICAL_PLANS.pro.limits.voice_minutes,
      knowledge_ingestion_mb: CANONICAL_PLANS.pro.limits.knowledge_ingestion_mb,
      workflow_executions: CANONICAL_PLANS.pro.limits.workflow_executions,
      lead_finder_searches: CANONICAL_PLANS.pro.limits.lead_finder_searches,
    },
  },
  enterprise: {
    id: 'pro',
    name: CANONICAL_PLANS.pro.name,
    priceEur: CANONICAL_PLANS.pro.price,
    status: 'active',
    limits: {
      ai_conversations: CANONICAL_PLANS.pro.limits.ai_conversations,
      ai_requests: CANONICAL_PLANS.pro.limits.ai_requests,
      ai_tokens: CANONICAL_PLANS.pro.limits.ai_tokens,
      whatsapp_messages: CANONICAL_PLANS.pro.limits.whatsapp_messages,
      email_messages: CANONICAL_PLANS.pro.limits.email_messages,
      instagram_messages: CANONICAL_PLANS.pro.limits.instagram_messages,
      messenger_messages: CANONICAL_PLANS.pro.limits.messenger_messages,
      web_chat_messages: CANONICAL_PLANS.pro.limits.web_chat_messages,
      receptionist_jobs: CANONICAL_PLANS.pro.limits.receptionist_jobs,
      voice_minutes: CANONICAL_PLANS.pro.limits.voice_minutes,
      knowledge_ingestion_mb: CANONICAL_PLANS.pro.limits.knowledge_ingestion_mb,
      workflow_executions: CANONICAL_PLANS.pro.limits.workflow_executions,
      lead_finder_searches: CANONICAL_PLANS.pro.limits.lead_finder_searches,
    },
  },
};

function resolveUsagePlan(planId?: string | null): PlanConfig {
  const normalized = normalizePlanId(planId);
  return CONFIGURABLE_PLANS[normalized === 'trial' ? 'free' : normalized];
}

export class UsageService {
  private static recordedKeys = new Map<string, number>();
  private static inMemoryTotals = new Map<string, number>();

  /**
   * Builds an in-memory aggregation key for rapid lookup.
   */
  private static getAggregateKey(userId: string, organizationId: string | null | undefined, metric: UsageMetricType, period: string): string {
    const scope = organizationId ? `workspace:${organizationId}` : `personal:${userId}`;
    return `${scope}:${metric}:${period}`;
  }

  /**
   * Current billing period string: YYYY-MM
   */
  static getCurrentPeriod(): string {
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  /**
   * Records a usage event with strict idempotency and dual attribution.
   */
  static async recordUsage(event: UsageEvent): Promise<UsageRecordResult> {
    const { userId, organizationId, metricType, quantity, idempotencyKey } = event;
    if (isSupabaseAdminConfigured) {
      if (!isValidUuid(userId) || (organizationId && !isValidUuid(organizationId))) {
        return { success: false, recorded: false, duplicate: false, metricType, quantity, error: 'Usage scope is invalid.' };
      }
      const { data, error } = await supabaseAdmin.rpc('record_usage_event', {
        p_user_id: userId,
        p_organization_id: organizationId || null,
        p_metric_type: metricType,
        p_quantity: quantity,
        p_idempotency_key: idempotencyKey ? createHash('sha256').update(idempotencyKey).digest('hex') : null,
      });
      if (error || typeof data !== 'boolean') {
        console.warn('[UsageService] Could not persist usage event.');
        return { success: false, recorded: false, duplicate: false, metricType, quantity, error: 'Could not persist usage event.' };
      }
      return { success: true, recorded: data, duplicate: !data, metricType, quantity };
    }

    const period = this.getCurrentPeriod();
    const aggKey = this.getAggregateKey(userId, organizationId, metricType, period);

    // 1. Idempotency Check: prevent duplicate billing on retried requests
    if (idempotencyKey) {
      const scopedKey = `${aggKey}:${idempotencyKey}`;
      if (this.recordedKeys.has(scopedKey)) {
        const currentTotal = this.inMemoryTotals.get(aggKey) || 0;
        return {
          success: true,
          recorded: false,
          duplicate: true,
          metricType,
          quantity,
          newMonthlyTotal: currentTotal,
        };
      }
      this.recordedKeys.set(scopedKey, Date.now());
      // Evict old keys if map exceeds 5000 entries
      if (this.recordedKeys.size > 5000) {
        const oldest = this.recordedKeys.keys().next().value;
        if (oldest) this.recordedKeys.delete(oldest);
      }
    }

    const prev = this.inMemoryTotals.get(aggKey) || 0;
    const newTotal = prev + quantity;
    this.inMemoryTotals.set(aggKey, newTotal);

    return {
      success: true,
      recorded: true,
      duplicate: false,
      metricType,
      quantity,
      newMonthlyTotal: newTotal,
    };
  }

  static async recordUsageEvent(event: UsageEvent): Promise<UsageRecordResult> {
    return this.recordUsage(event);
  }

  /**
   * Resolves the active plan for a user or organization.
   */
  static async resolveUserPlan(
    userId: string,
    organizationId?: string | null,
    planOverride?: string
  ): Promise<PlanConfig> {
    if (planOverride) {
      return resolveUsagePlan(planOverride);
    }

    if (!isSupabaseAdminConfigured) return CONFIGURABLE_PLANS.free;
    const { data, error } = await supabaseAdmin.from(organizationId ? 'organizations' : 'profiles')
      .select('plan').eq('id', organizationId ?? userId).maybeSingle();
    if (error || (organizationId && !data)) throw new UsageReadError('Could not load the current plan.');
    return resolveUsagePlan(data?.plan);
  }

  /** Preserve the raw workspace plan for atomic database comparisons. */
  static async resolveOrganizationPlanForAdmission(organizationId: string, sharedBilling = false): Promise<{ expectedPlan: string; plan: PlanConfig }> {
    if (!isSupabaseAdminConfigured || !isValidUuid(organizationId)) {
      throw new UsageReadError('Could not load the current workspace plan.');
    }
    const billingId = sharedBilling
      ? (await resolveBillingOrganizationId(organizationId, { requireConfirmedRead: true })).billingOrgId
      : organizationId;
    const { data, error } = await supabaseAdmin.from('organizations')
      .select('plan').eq('id', billingId).maybeSingle();
    if (error || !data || typeof data.plan !== 'string' || !data.plan.trim()) {
      throw new UsageReadError('Could not load the current workspace plan.');
    }
    return { expectedPlan: data.plan, plan: resolveUsagePlan(data.plan) };
  }

  /** Reserve one direct staff AI turn before context or model execution. */
  static async admitStaffAiTurn(organizationId: string, actorId: string, operationId: string): Promise<'admitted' | 'limit_reached' | 'unavailable'> {
    if (!isSupabaseAdminConfigured) return process.env.NODE_ENV === 'production' ? 'unavailable' : 'admitted';
    try {
      const { expectedPlan, plan } = await this.resolveOrganizationPlanForAdmission(organizationId, true);
      const { data, error } = await supabaseAdmin.rpc('admit_billed_ai_turn', {
        p_organization_id: organizationId, p_actor_id: actorId, p_expected_plan: expectedPlan,
        p_requests_limit: plan.limits.ai_requests, p_conversations_limit: plan.limits.ai_conversations ?? plan.limits.ai_requests,
        p_operation_id: operationId, p_staff: true,
      });
      if (error) return 'unavailable';
      return data === 'admitted' || data === 'limit_reached' ? data : 'unavailable';
    } catch {
      return 'unavailable';
    }
  }

  private static async getPersistedPeriodTotals(
    userId: string,
    organizationId: string | null | undefined,
    period: string,
  ): Promise<Partial<Record<UsageMetricType, number>>> {
    if (!isSupabaseAdminConfigured || (!isValidUuid(userId) && !isValidUuid(organizationId))) {
      return {};
    }

    const start = new Date(`${period}-01T00:00:00.000Z`);
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
    const { data, error } = await supabaseAdmin.rpc('get_usage_period_totals', {
      p_user_id: isValidUuid(userId) ? userId : null,
      p_organization_id: isValidUuid(organizationId) ? organizationId : null,
      p_start: start.toISOString(),
      p_end: end.toISOString(),
    });
    if (error || !Array.isArray(data)) throw new UsageReadError('Could not load monthly usage.');
    const totals: Partial<Record<UsageMetricType, number>> = Object.create(null);
    for (const row of data as Array<{ metric_type: UsageMetricType; total: number | string }>) {
      totals[row.metric_type] = Number(row.total);
    }
    return totals;
  }

  /**
   * Checks whether the user is entitled to perform an operation according to their plan limits.
   */
  static async checkEntitlement(
    userId: string,
    metricType: UsageMetricType,
    requiredQuantity = 1,
    organizationId?: string | null,
    planOverride?: string
  ): Promise<EntitlementCheckResult> {
    const plan = await this.resolveUserPlan(userId, organizationId, planOverride);
    const limit = plan.limits[metricType] ?? -1;

    // -1 represents unlimited allowance
    if (limit === -1) {
      return {
        allowed: true,
        planId: plan.id,
        planName: plan.name,
        metricType,
        currentUsage: 0,
        limit: -1,
        remaining: Infinity,
        percentUsed: 0,
        quotaExceeded: false,
      };
    }

    const period = this.getCurrentPeriod();
    const aggKey = this.getAggregateKey(userId, organizationId, metricType, period);
    const memUsage = isSupabaseAdminConfigured ? 0 : this.inMemoryTotals.get(aggKey) || 0;
    const dbTotals = await this.getPersistedPeriodTotals(userId, organizationId, period);
    const dbUsage = dbTotals[metricType] || 0;
    const currentUsage = Math.max(memUsage, dbUsage);

    const remaining = Math.max(0, limit - currentUsage);
    const quotaExceeded = currentUsage + requiredQuantity > limit;
    const percentUsed = Math.min(100, Math.round((currentUsage / limit) * 100));

    return {
      allowed: !quotaExceeded,
      planId: plan.id,
      planName: plan.name,
      metricType,
      currentUsage,
      limit,
      remaining,
      percentUsed,
      quotaExceeded,
      reason: quotaExceeded
        ? `Monthly quota for ${metricType} exceeded on ${plan.name} (${currentUsage}/${limit} used). Upgrade plan to continue.`
        : undefined,
    };
  }

  /**
   * Returns a complete monthly usage breakdown across all metrics for a tenant.
   */
  static async getMonthlySummary(userId: string, organizationId?: string | null): Promise<MonthlyUsageSummary> {
    const period = this.getCurrentPeriod();
    const [plan, dbTotals] = await Promise.all([
      this.resolveUserPlan(userId, organizationId),
      this.getPersistedPeriodTotals(userId, organizationId, period),
    ]);

    const metricsList: UsageMetricType[] = [
      'ai_conversations',
      'ai_requests',
      'ai_tokens',
      'whatsapp_messages',
      'email_messages',
      'instagram_messages',
      'messenger_messages',
      'web_chat_messages',
      'receptionist_jobs',
      'voice_minutes',
      'knowledge_ingestion_mb',
      'workflow_executions',
    ];

    const metricsSummary: Record<UsageMetricType, { currentUsage: number; limit: number; percentUsed: number }> = {} as any;

    for (const m of metricsList) {
      const aggKey = this.getAggregateKey(userId, organizationId, m, period);
      const memUsage = isSupabaseAdminConfigured ? 0 : this.inMemoryTotals.get(aggKey) || 0;
      const currentUsage = Math.max(memUsage, dbTotals[m] || 0);
      const limit = plan.limits[m] ?? -1;
      const percentUsed = limit === -1 ? 0 : Math.min(100, Math.round((currentUsage / limit) * 100));

      metricsSummary[m] = {
        currentUsage,
        limit,
        percentUsed,
      };
    }

    return {
      periodMonth: period,
      userId,
      organizationId,
      metrics: metricsSummary,
    };
  }
}

export class UsageReadError extends Error {}
