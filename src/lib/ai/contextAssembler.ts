/**
 * StarX-Flow Unified AI Context Assembler
 * Parallel, bounded-timeout loader merging 5 real workspace layers:
 * 1. Verified Business Profile (+ org/profile fallback)
 * 2. Scoped Customer 360Â° CRM Dossier (lead, deals, bookings, orders, tasks, cross-channel thread preview)
 * 3. Workspace Operational Memories (`business_memories`, `agent_memories`, custom `agents`)
 * 4. Active Workflow Automation Directives
 * 5. Hybrid Semantic RAG Knowledge Chunks
 */

import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { isValidUuid, lookupExistingOrganizationId } from '../crm/organizationHelper';
import { BusinessProfileService, BusinessReceptionistProfile } from './businessProfileService';
import { KnowledgeEngine, KnowledgeMatch } from './knowledgeEngine';
import { MetaCatalogService, MetaCatalogProductRecord } from '../meta/catalogService';
import { CustomIndustryService } from '../industries/customIndustryService';
import { resolveEffectiveIndustryIntelligence } from '../industries/templates';
import type { EffectiveIndustryIntelligence } from '../industries/types';
import { GovernedMemoryEngine } from '../sxie/memory/memoryEngine';
import {
  KnowledgeConflictDetector,
  findRelevantKnowledgeConflicts,
  isHighRiskConflict,
  type ExtendedConflictRecord,
} from '../sxie/knowledge/conflictDetector';
import { KnowledgeGraphService } from '../sxie/graph/knowledgeGraphService';
import { KnowledgeVersioningService } from '../sxie/knowledge/versioningService';
import { isSensitiveInternalContent } from '../sxie/knowledge/factExtractor';
import { buildWave1Context, wave1RuntimeSelection } from '../sxie/native/wave1';
import { recordTelemetrySpan } from '../sxie/observability/tracer';

export interface AssembledCrmDossier {
  leadId: string;
  name: string;
  companyName?: string | null;
  industry?: string | null;
  city?: string | null;
  status: string;
  score: number;
  dealValue: number;
  currency: string;
  tags: string[];
  notes?: string | null;
  aiSummary?: string | null;
  deals: Array<{ title: string; value: number; status: string }>;
  upcomingAppointments: Array<{ id: string; serviceName: string; startTime: string; status: string }>;
  recentOrders: Array<{ orderNumber: string; status: string; paymentStatus: string; totalAmount: number; currency: string }>;
  openTasks: Array<{ title: string; priority: string; dueDate?: string | null }>;
  otherChannelSummary?: string | null;
}

export interface AssembledAIContext {
  organizationId: string;
  businessProfile: BusinessReceptionistProfile;
  industryIntelligence: EffectiveIndustryIntelligence;
  verifiedFactsSection: string;
  crmDossier: AssembledCrmDossier | null;
  businessMemories: Array<{ category: string; key: string; value: string }>;
  customerMemories: Array<{ key: string; value: string }>;
  agentPersonaOverrides: Array<{ name: string; role: string; system_prompt: string }>;
  activeWorkflows: Array<{ name: string; channel: string; trigger: string; custom_prompt?: string | null }>;
  ragMatches: KnowledgeMatch[];
  catalogProducts: MetaCatalogProductRecord[];
  catalogSyncInfo: { hasSelectedCatalog: boolean; staleWarning: boolean; lastSyncedAt: string | null };
  hybridGrounding?: {
    graphFacts: string[];
    openConflicts: string[];
    shouldAbstain: boolean;
    conflictBlocked?: boolean;
    abstentionReason?: string;
    evidenceConfidence: number;
  };
  governedMemories?: Array<{ tier: string; key: string; content: string }>;
  contextSourcesUsed: string[];
}

export class AIContextAssembler {
  /**
   * Assembles full real-time workspace + customer intelligence with bounded latency.
   */
  static async assemble(params: {
    userId: string;
    organizationId?: string | null;
    leadId?: string | null;
    customerPhone?: string | null;
    customerEmail?: string | null;
    conversationId?: string | null;
    channel: string;
    query: string;
    simulateProfile?: Partial<BusinessReceptionistProfile>;
    referenceTimestamp?: string;
    publicContextOnly?: boolean;
    knowledgeCategories?: string[];
    verifiedWorkspace?: boolean;
  }): Promise<AssembledAIContext> {
    const rawOrg = params.organizationId || params.userId;
    let resolvedOrg = rawOrg;

    if (!params.verifiedWorkspace && isSupabaseAdminConfigured && (isValidUuid(params.userId) || isValidUuid(rawOrg))) {
      try {
        resolvedOrg = (await lookupExistingOrganizationId(params.userId, rawOrg)) || rawOrg;
      } catch {
        resolvedOrg = rawOrg;
      }
    }

    const validOrgUuid = isValidUuid(resolvedOrg) ? resolvedOrg : null;
    const validUserUuid = isValidUuid(params.userId) ? params.userId : null;
    const validLeadUuid = isValidUuid(params.leadId) ? params.leadId : null;
    const profileTask = BusinessProfileService.getProfile(
      resolvedOrg,
      params.verifiedWorkspace ? resolvedOrg : params.userId,
      params.verifiedWorkspace,
    ).then((profile): BusinessReceptionistProfile => {
      if (params.publicContextOnly) {
        return { ...profile, customInstructions: undefined, handoffRules: undefined, faqs: [] };
      }
      return params.simulateProfile ? { ...profile, ...params.simulateProfile } : profile;
    });
    const parsedRef = params.referenceTimestamp ? new Date(params.referenceTimestamp) : null;
    const referenceDate = parsedRef && !Number.isNaN(parsedRef.getTime()) ? parsedRef : new Date();

    const loadCore = async (): Promise<AssembledAIContext> => {
      const needsCatalog = /(price|cost|catalog|product|item|buy|order|menu|shop|stock|available|₹|\$|€)/i.test(
        params.query || ''
      );
      const [businessProfile, customIndustry, baseRagMatches, graphResult, openConflicts, dbContext, catalogRes, sxieMemories] = await Promise.all([
        profileTask,
        params.publicContextOnly ? null : profileTask.then((profile) =>
          CustomIndustryService.findByIdOrName({
            organizationId: resolvedOrg,
            customIndustryId: profile.customIndustryId,
            businessType: profile.businessType,
            fallbackUserId: params.userId,
          }).catch(() => null)),
        params.publicContextOnly
          ? Promise.resolve([])
          : KnowledgeEngine.retrieveRelevantContext(params.userId, params.query, 6, resolvedOrg, params.verifiedWorkspace),
        params.publicContextOnly
          ? Promise.resolve({ entities: [], edges: [], summaryLines: [] as string[] })
          : KnowledgeGraphService.traverseNeighborhood({
              organizationId: resolvedOrg,
              query: params.query,
              audience: 'customer',
              maxDepth: 2,
              maxNodes: 10,
            }).catch(() => ({ entities: [], edges: [], summaryLines: [] as string[] })),
        params.publicContextOnly
          ? Promise.resolve([] as ExtendedConflictRecord[])
          : KnowledgeConflictDetector.listOpenConflicts(resolvedOrg).catch(
              () => [] as ExtendedConflictRecord[]
            ),
        !params.publicContextOnly && isSupabaseAdminConfigured && (validOrgUuid || (!params.verifiedWorkspace && validUserUuid))
          ? this.loadDatabaseIntelligence({
              orgId: validOrgUuid,
              userId: validUserUuid,
              leadId: validLeadUuid,
              conversationId: params.conversationId || null,
              channel: params.channel,
              verifiedWorkspace: params.verifiedWorkspace,
            })
          : Promise.resolve({
              crmDossier: null,
              businessMemories: [],
              customerMemories: [],
              agentPersonaOverrides: [],
              activeWorkflows: [],
            }),
        needsCatalog
          ? MetaCatalogService.searchProducts({
              organizationId: resolvedOrg,
              query: params.query,
              limit: 6,
            }).catch(() => ({
              hasSelectedCatalog: false,
              staleWarning: false,
              lastSyncedAt: null,
              products: [] as MetaCatalogProductRecord[],
            }))
          : Promise.resolve({
              hasSelectedCatalog: false,
              staleWarning: false,
              lastSyncedAt: null,
              products: [] as MetaCatalogProductRecord[],
            }),
        params.publicContextOnly
          ? Promise.resolve([])
          : GovernedMemoryEngine.queryMemories({
              organizationId: resolvedOrg,
              leadId: validLeadUuid,
              conversationId: params.conversationId || null,
              query: params.query,
              limit: 5,
            }).catch(() => []),
      ]);

      const rawRagMatches: KnowledgeMatch[] = (baseRagMatches || []).filter((m) => {
        const version = KnowledgeVersioningService.getVersionRecord(resolvedOrg, m.chunkId);
        if (version && (version.sourceStatus === 'draft' || version.sourceStatus === 'archived')) {
          return false;
        }
        return !isSensitiveInternalContent(m.content, m.documentTitle);
      });

      const relevantConflicts = findRelevantKnowledgeConflicts(
        openConflicts,
        params.query,
        rawRagMatches.map((m) => m.documentId)
      );
      const conflictBlocked = relevantConflicts.some(isHighRiskConflict);
      const shouldAbstain =
        conflictBlocked ||
        (rawRagMatches.length === 0 && graphResult.summaryLines.length === 0);
      const hybridGrounded = params.publicContextOnly
        ? null
        : {
            graphFacts: graphResult.summaryLines,
            openConflicts: relevantConflicts,
            shouldAbstain,
            conflictBlocked,
            abstentionReason: conflictBlocked
              ? `Conflicting knowledge on ${relevantConflicts.find(isHighRiskConflict)?.factKey || relevantConflicts[0].factKey}`
              : undefined,
            evidenceConfidence: rawRagMatches[0]?.score ?? (graphResult.summaryLines.length > 0 ? 0.48 : 0),
          };

      const scopedCats = (params.knowledgeCategories || [])
        .map((c) => c.trim().toLowerCase())
        .filter(Boolean);
      const ragMatches =
        scopedCats.length > 0
          ? rawRagMatches.filter((m) =>
              scopedCats.some(
                (cat) =>
                  m.documentTitle.toLowerCase().includes(cat) ||
                  String((m as any).category || '').toLowerCase().includes(cat)
              )
            )
          : rawRagMatches;

      const industryIntelligence = resolveEffectiveIndustryIntelligence({
        businessType: businessProfile.businessType,
        industryId: businessProfile.industryId,
        customIndustry,
      });
      const verifiedFactsSection = BusinessProfileService.formatSystemContext(businessProfile, referenceDate);

      const contextMode = wave1RuntimeSelection('context');
      if (params.verifiedWorkspace && hybridGrounded && contextMode !== 'typescript') {
        const start = performance.now();
        const bundle = buildWave1Context({
          trustedRules: ['Ground customer answers in active authorized workspace evidence.'],
          verifiedBusinessFacts: verifiedFactsSection,
          hybridRetrieval: {
            ...hybridGrounded,
            contextText: '',
            matches: ragMatches.map(match => ({ ...match, documentId: '', sourceUrl: match.sourceUrl ?? undefined })),
            sourcesCited: ragMatches.map(match => ({ title: match.documentTitle, sourceUrl: match.sourceUrl ?? undefined, score: match.score })),
            hasSufficientContext: !hybridGrounded.shouldAbstain,
            excludedSensitiveCount: 0,
            excludedNonActiveCount: 0,
          },
          memories: sxieMemories,
          recentMessages: [{ role: 'customer', content: params.query }],
          availableToolNames: [],
        });
        recordTelemetrySpan({
          organizationId: resolvedOrg, correlationId: params.conversationId ?? 'verified-context',
          stage: 'budgeted_context_comparison', status: 'ok', durationMs: performance.now() - start,
          detail: { mode: contextMode, approxTokens: bundle.approxTokens, conflictBlocked: bundle.conflictBlocked },
        });
      }

      const contextSourcesUsed: string[] = [
        `Industry: ${industryIntelligence.industryLabel} (${industryIntelligence.templateId}@${industryIntelligence.templateVersion})`,
      ];
      if (businessProfile.isConfigured || businessProfile.services.length > 0) {
        contextSourcesUsed.push('Business Profile');
      }
      if (dbContext.crmDossier) contextSourcesUsed.push('CRM 360 Dossier');
      if (ragMatches.length > 0) contextSourcesUsed.push(`Knowledge Base (${ragMatches.length})`);
      if (catalogRes.products.length > 0) {
        contextSourcesUsed.push(`Meta Catalog (${catalogRes.products.length})`);
      }
      if (dbContext.businessMemories.length > 0 || dbContext.customerMemories.length > 0) {
        contextSourcesUsed.push('Workspace & Customer Memory');
      }
      if (dbContext.activeWorkflows.length > 0) {
        contextSourcesUsed.push('Active Workflows');
      }
      if (hybridGrounded && hybridGrounded.graphFacts.length > 0) {
        contextSourcesUsed.push(`Knowledge Graph (${hybridGrounded.graphFacts.length})`);
      }
      if (sxieMemories.length > 0) {
        contextSourcesUsed.push(`Governed Memory (${sxieMemories.length})`);
      }

      return {
        organizationId: resolvedOrg,
        businessProfile,
        industryIntelligence,
        verifiedFactsSection,
        crmDossier: dbContext.crmDossier,
        businessMemories: dbContext.businessMemories,
        customerMemories: dbContext.customerMemories,
        agentPersonaOverrides: dbContext.agentPersonaOverrides,
        activeWorkflows: dbContext.activeWorkflows,
        ragMatches,
        catalogProducts: catalogRes.products,
        catalogSyncInfo: {
          hasSelectedCatalog: catalogRes.hasSelectedCatalog,
          staleWarning: catalogRes.staleWarning,
          lastSyncedAt: catalogRes.lastSyncedAt,
        },
        hybridGrounding: hybridGrounded
          ? {
              graphFacts: hybridGrounded.graphFacts,
              openConflicts: hybridGrounded.openConflicts.map((c) => c.summary),
              shouldAbstain: hybridGrounded.shouldAbstain,
              conflictBlocked: hybridGrounded.conflictBlocked,
              abstentionReason: hybridGrounded.abstentionReason,
              evidenceConfidence: hybridGrounded.evidenceConfidence,
            }
          : undefined,
        governedMemories: sxieMemories.map((m) => ({
          tier: m.tier,
          key: m.memoryKey,
          content: m.content,
        })),
        contextSourcesUsed,
      };
    };

    // The durable worker applies its own deadline and can retry context storage failures.
    if (params.verifiedWorkspace) return loadCore();

    // The optional enrichment budget starts alongside the profile lookup.
    const timeoutFallback = async (): Promise<AssembledAIContext> => {
      const merged = await profileTask;
      const industryIntelligence = resolveEffectiveIndustryIntelligence({
        businessType: merged.businessType,
        industryId: merged.industryId,
      });
      return {
        organizationId: resolvedOrg,
        businessProfile: merged,
        industryIntelligence,
        verifiedFactsSection: BusinessProfileService.formatSystemContext(merged, referenceDate),
        crmDossier: null,
        businessMemories: [],
        customerMemories: [],
        agentPersonaOverrides: [],
        activeWorkflows: [],
        ragMatches: [],
        catalogProducts: [],
        catalogSyncInfo: { hasSelectedCatalog: false, staleWarning: false, lastSyncedAt: null },
        contextSourcesUsed: merged.isConfigured ? ['Business Profile'] : [],
      };
    };

    let timer: ReturnType<typeof setTimeout> | undefined;
    const enrichmentBudget = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, 2400);
    });
    try {
      return await Promise.race([loadCore(), enrichmentBudget.then(timeoutFallback)]);
    } finally {
      clearTimeout(timer);
    }
  }

  private static async loadDatabaseIntelligence(params: {
    orgId: string | null;
    userId: string | null;
    leadId: string | null;
    conversationId: string | null;
    channel: string;
    verifiedWorkspace?: boolean;
  }): Promise<{
    crmDossier: AssembledCrmDossier | null;
    businessMemories: Array<{ category: string; key: string; value: string }>;
    customerMemories: Array<{ key: string; value: string }>;
    agentPersonaOverrides: Array<{ name: string; role: string; system_prompt: string }>;
    activeWorkflows: Array<{ name: string; channel: string; trigger: string; custom_prompt?: string | null }>;
  }> {
    const workspaceScope = params.orgId && 'organization_id.eq.' + params.orgId;
    const legacyOwnerScope = !params.verifiedWorkspace && params.userId
      && 'and(organization_id.is.null,user_id.eq.' + params.userId + ')';
    const scopeFilter = [workspaceScope, legacyOwnerScope].filter(Boolean).join(',');
    const crmTask = this.loadCrmIntelligence(scopeFilter, params);
    const [bMemRes, agentsRes, wfRes, crmRes] = await Promise.allSettled([
      supabaseAdmin
        .from('business_memories')
        .select('category, key, value')
        .or(scopeFilter)
        .limit(20),
      params.verifiedWorkspace
        ? Promise.resolve({ data: [] })
        : supabaseAdmin
            .from('agents')
            .select('name, role, system_prompt, is_active')
            .or(scopeFilter)
            .eq('is_active', true)
            .limit(8),
      supabaseAdmin
        .from('workflows')
        .select('name, channel, trigger, custom_prompt')
        .or(scopeFilter)
        .eq('is_active', true)
        .limit(10),
      crmTask,
    ]);

    const businessMemories =
      bMemRes.status === 'fulfilled' && Array.isArray(bMemRes.value.data)
        ? bMemRes.value.data
            .filter((m: any) => m.key && m.value)
            .map((m: any) => ({ category: m.category || 'general', key: m.key, value: m.value }))
        : [];

    const agentPersonaOverrides =
      agentsRes.status === 'fulfilled' && Array.isArray(agentsRes.value.data)
        ? agentsRes.value.data.map((a: any) => ({
            name: a.name,
            role: a.role,
            system_prompt: a.system_prompt || '',
          }))
        : [];

    const channelLower = params.channel.toLowerCase();
    const activeWorkflows =
      wfRes.status === 'fulfilled' && Array.isArray(wfRes.value.data)
        ? wfRes.value.data
            .filter(
              (w: any) =>
                !w.channel ||
                w.channel.toLowerCase() === 'all' ||
                w.channel.toLowerCase() === channelLower ||
                params.channel === 'Sandbox'
            )
            .map((w: any) => ({
              name: w.name,
              channel: w.channel || 'All',
              trigger: w.trigger || 'Inbound Message',
              custom_prompt: w.custom_prompt || null,
            }))
        : [];

    return {
      crmDossier: crmRes.status === 'fulfilled' ? crmRes.value.crmDossier : null,
      businessMemories,
      customerMemories: crmRes.status === 'fulfilled' ? crmRes.value.customerMemories : [],
      agentPersonaOverrides,
      activeWorkflows,
    };
  }

  private static async loadCrmIntelligence(
    scopeFilter: string,
    params: { leadId: string | null; conversationId: string | null },
  ): Promise<Pick<AssembledAIContext, 'crmDossier' | 'customerMemories'>> {
    if (!params.leadId) return { crmDossier: null, customerMemories: [] };

    const { data: leadRow, error } = await supabaseAdmin
      .from('leads')
      .select('id, name, company_name, industry, city, status, score, deal_value, currency, tags, notes, ai_summary')
      .eq('id', params.leadId)
      .or(scopeFilter)
      .maybeSingle();
    if (error || !leadRow) return { crmDossier: null, customerMemories: [] };

    const [dealsRes, apptsRes, ordersRes, tasksRes, convosRes, memoriesRes] = await Promise.allSettled([
      supabaseAdmin
        .from('crm_deals')
        .select('title, value, status')
        .eq('lead_id', leadRow.id)
        .order('updated_at', { ascending: false })
        .limit(3),
      supabaseAdmin
        .from('appointments')
        .select('id, service_name, start_time, status')
        .eq('lead_id', leadRow.id)
        .neq('status', 'cancelled')
        .order('start_time', { ascending: false })
        .limit(3),
      supabaseAdmin
        .from('orders')
        .select('order_number, status, payment_status, total_amount, currency')
        .eq('lead_id', leadRow.id)
        .order('created_at', { ascending: false })
        .limit(3),
      supabaseAdmin
        .from('tasks')
        .select('title, priority, due_date')
        .eq('lead_id', leadRow.id)
        .neq('status', 'completed')
        .order('created_at', { ascending: false })
        .limit(3),
      supabaseAdmin
        .from('conversations')
        .select('id, channel, last_message, last_message_at')
        .eq('lead_id', leadRow.id)
        .order('last_message_at', { ascending: false })
        .limit(3),
      supabaseAdmin
        .from('agent_memories')
        .select('key, value')
        .eq('lead_id', leadRow.id)
        .order('created_at', { ascending: false })
        .limit(12),
    ]);

    const otherConvo =
      convosRes.status === 'fulfilled' && Array.isArray(convosRes.value.data)
        ? convosRes.value.data.find(
            (c: any) => c.id !== params.conversationId && c.last_message
          )
        : null;

    const crmDossier: AssembledCrmDossier = {
      leadId: leadRow.id,
      name: leadRow.name,
      companyName: leadRow.company_name,
      industry: leadRow.industry,
      city: leadRow.city,
      status: leadRow.status || 'new',
      score: Number(leadRow.score || 50),
      dealValue: Number(leadRow.deal_value || 0),
      currency: leadRow.currency || 'EUR',
      tags: Array.isArray(leadRow.tags) ? leadRow.tags : [],
      notes: leadRow.notes,
      aiSummary: leadRow.ai_summary,
      deals:
        dealsRes.status === 'fulfilled' && Array.isArray(dealsRes.value.data)
          ? dealsRes.value.data.map((d: any) => ({
              title: d.title,
              value: Number(d.value || 0),
              status: d.status || 'open',
            }))
          : [],
      upcomingAppointments:
        apptsRes.status === 'fulfilled' && Array.isArray(apptsRes.value.data)
          ? apptsRes.value.data.map((a: any) => ({
              id: a.id,
              serviceName: a.service_name,
              startTime: a.start_time,
              status: a.status,
            }))
          : [],
      recentOrders:
        ordersRes.status === 'fulfilled' && Array.isArray(ordersRes.value.data)
          ? ordersRes.value.data.map((o: any) => ({
              orderNumber: o.order_number,
              status: o.status,
              paymentStatus: o.payment_status,
              totalAmount: Number(o.total_amount || 0),
              currency: o.currency || 'EUR',
            }))
          : [],
      openTasks:
        tasksRes.status === 'fulfilled' && Array.isArray(tasksRes.value.data)
          ? tasksRes.value.data.map((t: any) => ({
              title: t.title,
              priority: t.priority,
              dueDate: t.due_date,
            }))
          : [],
      otherChannelSummary: otherConvo
        ? `${otherConvo.channel}: "${String(otherConvo.last_message).slice(0, 140)}"`
        : null,
    };
    const customerMemories =
      memoriesRes.status === 'fulfilled' && Array.isArray(memoriesRes.value.data)
        ? memoriesRes.value.data.filter((m) => m.key && m.value).map((m) => ({ key: m.key, value: m.value }))
        : [];
    return { crmDossier, customerMemories };
  }

  /**
   * Formats assembled multi-layer context into clean structured prompt blocks.
   */
  static formatPromptBlocks(assembled: AssembledAIContext): string {
    const sections: string[] = [assembled.verifiedFactsSection];

    if (assembled.businessMemories.length > 0) {
      sections.push(
        `\n[WORKSPACE OPERATIONAL RULES & MEMORIES]:\n` +
          assembled.businessMemories
            .map((m) => `- [${m.category}] ${m.key}: ${m.value}`)
            .join('\n')
      );
    }

    if (assembled.activeWorkflows.length > 0) {
      const wfDirectives = assembled.activeWorkflows
        .map((w) => `- Workflow "${w.name}" (${w.channel}): ${w.custom_prompt || w.trigger}`)
        .join('\n');
      sections.push(`\n[ACTIVE WORKFLOW RULES]:\n${wfDirectives}`);
    }

    if (assembled.crmDossier) {
      const c = assembled.crmDossier;
      const lines = [
        `Name: ${c.name}${c.companyName ? ` (${c.companyName})` : ''}`,
        `Pipeline Stage/Status: ${c.status} (ICP Fit Score: ${c.score}/100${c.dealValue > 0 ? `, Deal Value: ${c.dealValue} ${c.currency}` : ''})`,
      ];
      if (c.industry || c.city) {
        lines.push(`Segment: ${[c.industry, c.city].filter(Boolean).join(' Â· ')}`);
      }
      if (c.aiSummary) lines.push(`Prior CRM Summary: ${c.aiSummary}`);
      if (c.notes) lines.push(`Staff CRM Notes: ${c.notes}`);
      if (c.deals.length > 0) {
        lines.push(
          `Active Deals: ${c.deals.map((d) => `"${d.title}" (${d.value}â‚¬, ${d.status})`).join('; ')}`
        );
      }
      if (c.upcomingAppointments.length > 0) {
        lines.push(
          `Appointments: ${c.upcomingAppointments
            .map((a) => `${a.serviceName} on ${a.startTime} [${a.status}] (id:${a.id})`)
            .join('; ')}`
        );
      }
      if (c.recentOrders.length > 0) {
        lines.push(
          `Recent Orders: ${c.recentOrders
            .map((o) => `${o.orderNumber} (${o.status}, payment:${o.paymentStatus}, ${o.totalAmount} ${o.currency})`)
            .join('; ')}`
        );
      }
      if (c.openTasks.length > 0) {
        lines.push(`Open Staff Tasks: ${c.openTasks.map((t) => `${t.title} [${t.priority}]`).join('; ')}`);
      }
      if (c.otherChannelSummary) {
        lines.push(`Recent Cross-Channel Context: ${c.otherChannelSummary}`);
      }
      if (assembled.customerMemories.length > 0) {
        lines.push(
          `Saved Customer Preferences: ${assembled.customerMemories.map((m) => `${m.key}=${m.value}`).join(' | ')}`
        );
      }
      sections.push(`\n[CUSTOMER 360 CRM DOSSIER â€” VERIFIED CURRENT CONTACT]:\n${lines.join('\n')}`);
    } else if (assembled.customerMemories.length > 0) {
      sections.push(
        `\n[CUSTOMER MEMORIES]:\n` +
          assembled.customerMemories.map((m) => `- ${m.key}: ${m.value}`).join('\n')
      );
    }

    if (assembled.ragMatches.length > 0) {
      sections.push(
        `\n[OFFICIAL BUSINESS KNOWLEDGE BASE — VERIFIED EXCERPTS]:\n` +
          assembled.ragMatches
            .map((c) => `- (${c.documentTitle}, relevance ${Math.round(c.score * 100)}%): ${c.content}`)
            .join('\n')
      );
    }

    if (assembled.catalogSyncInfo?.hasSelectedCatalog) {
      const freshnessNote = assembled.catalogSyncInfo.staleWarning
        ? `WARNING: Catalog sync may be outdated (last synced: ${assembled.catalogSyncInfo.lastSyncedAt || 'never'}). If customer asks for real-time confirmation and sync is stale, state the timestamp or escalate via escalateToHuman.`
        : `Last synchronized: ${assembled.catalogSyncInfo.lastSyncedAt}`;

      if (assembled.catalogProducts.length > 0) {
        sections.push(
          `\n[SYNCHRONIZED META PRODUCT CATALOG — VERIFIED READ-ONLY INVENTORY (${freshnessNote})]:\n` +
            assembled.catalogProducts
              .map((p) => {
                const priceDisplay =
                  p.formattedPrice ||
                  (p.salePriceAmount !== null
                    ? `${p.salePriceAmount} ${p.currency || ''}`.trim()
                    : p.priceAmount !== null
                      ? `${p.priceAmount} ${p.currency || ''}`.trim()
                      : 'Price not listed');
                const variantStr =
                  p.variants.length > 0
                    ? ` | Variants: ${p.variants.map((v) => `${v.attribute}=${v.value}`).join(', ')}`
                    : '';
                const urlStr = p.productUrl ? ` | URL: ${p.productUrl}` : '';
                const brandStr = p.brand ? ` (${p.brand})` : '';
                return `- ${p.title}${brandStr} | Price: ${priceDisplay} | Availability: ${p.availability}${variantStr}${urlStr}${p.description ? ` — ${p.description.slice(0, 180)}` : ''}`;
              })
              .join('\n')
        );
      } else {
        sections.push(
          `\n[SYNCHRONIZED META PRODUCT CATALOG — ${freshnessNote}]: No close product match found in initial search; call searchCatalogProducts before concluding unavailability.`
        );
      }
    }

    return sections.join('\n');
  }
}
