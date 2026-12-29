/**
 * StarX Flow — Smart Setup Checklist Service
 * Derives setup progress dynamically from real persisted workspace state,
 * adapts to selected industry, plan entitlements, and external channel approvals,
 * and persists skip/dismiss/reopen preferences per workspace.
 */

import { supabaseAdmin, isSupabaseAdminConfigured } from '../supabaseAdmin';
import { BusinessProfileService } from '../ai/businessProfileService';
import { isValidUuid } from '../crm/organizationHelper';
import { loadOrganizationEntitlements } from '../entitlements/enforceEntitlement';
import { resolveEffectiveIndustryIntelligence } from '../industries/templates';

export type SetupStepStatus = 'completed' | 'skipped' | 'pending' | 'blocked_external';

export interface SmartChecklistStep {
  id: string;
  title: string;
  description: string;
  ctaLabel: string;
  targetSection?: string;
  targetRoute?: string;
  status: SetupStepStatus;
  optional: boolean;
  externalNote?: string;
}

export interface SmartChecklistState {
  organizationId: string;
  industryLabel: string;
  categoryLabel: string;
  planId: string;
  progressPercent: number;
  completedCount: number;
  skippedCount: number;
  totalSteps: number;
  isAllDone: boolean;
  checklistDismissed: boolean;
  reopenedAt: string | null;
  steps: SmartChecklistStep[];
}

const inMemorySetupState = new Map<
  string,
  { dismissedSteps: string[]; checklistDismissed: boolean; reopenedAt: string | null }
>();

export class SmartChecklistService {
  static clearInMemory(): void {
    inMemorySetupState.clear();
  }

  static async getWorkspaceSetupState(organizationId: string): Promise<{
    dismissedSteps: string[];
    checklistDismissed: boolean;
    reopenedAt: string | null;
  }> {
    if (isSupabaseAdminConfigured && isValidUuid(organizationId)) {
      try {
        const { data } = await supabaseAdmin
          .from('workspace_setup_state')
          .select('dismissed_steps, checklist_dismissed, reopened_at')
          .eq('organization_id', organizationId)
          .maybeSingle();
        if (data) {
          return {
            dismissedSteps: Array.isArray(data.dismissed_steps) ? data.dismissed_steps.map(String) : [],
            checklistDismissed: data.checklist_dismissed === true,
            reopenedAt: data.reopened_at ? String(data.reopened_at) : null,
          };
        }
      } catch {
        // Fallback smoothly
      }
    }
    return (
      inMemorySetupState.get(organizationId) || {
        dismissedSteps: [],
        checklistDismissed: false,
        reopenedAt: null,
      }
    );
  }

  static async updateWorkspaceSetupState(params: {
    organizationId: string;
    userId: string;
    action: 'skip_step' | 'unskip_step' | 'dismiss_checklist' | 'reopen_checklist';
    stepId?: string;
  }): Promise<{ dismissedSteps: string[]; checklistDismissed: boolean; reopenedAt: string | null }> {
    const current = await this.getWorkspaceSetupState(params.organizationId);
    let dismissedSteps = [...current.dismissedSteps];
    let checklistDismissed = current.checklistDismissed;
    let reopenedAt = current.reopenedAt;

    if (params.action === 'skip_step' && params.stepId && !dismissedSteps.includes(params.stepId)) {
      dismissedSteps.push(params.stepId);
    } else if (params.action === 'unskip_step' && params.stepId) {
      dismissedSteps = dismissedSteps.filter((s) => s !== params.stepId);
    } else if (params.action === 'dismiss_checklist') {
      checklistDismissed = true;
    } else if (params.action === 'reopen_checklist') {
      checklistDismissed = false;
      reopenedAt = new Date().toISOString();
    }

    if (isSupabaseAdminConfigured && isValidUuid(params.organizationId)) {
      try {
        await supabaseAdmin.from('workspace_setup_state').upsert({
          organization_id: params.organizationId,
          dismissed_steps: dismissedSteps,
          checklist_dismissed: checklistDismissed,
          reopened_at: reopenedAt,
          updated_by: isValidUuid(params.userId) ? params.userId : null,
          updated_at: new Date().toISOString(),
        });
      } catch {
        // Store in memory if DB not yet migrated
      }
    }

    const next = { dismissedSteps, checklistDismissed, reopenedAt };
    inMemorySetupState.set(params.organizationId, next);
    return next;
  }

  static async computeChecklist(params: {
    organizationId: string;
    userId: string;
  }): Promise<SmartChecklistState> {
    const orgId = params.organizationId || params.userId;
    const [profile, ent, setupState] = await Promise.all([
      BusinessProfileService.getProfile(orgId, params.userId),
      loadOrganizationEntitlements(orgId),
      this.getWorkspaceSetupState(orgId),
    ]);

    const intel = resolveEffectiveIndustryIntelligence({
      businessType: profile.businessType,
      industryId: profile.industryId,
    });

    let kbDocsCount = 0;
    let traceCount = 0;
    let workflowCount = 0;
    let calendarCount = 0;
    let customAgentConfigured = false;
    let connectedChannelsCount = 0;

    if (isSupabaseAdminConfigured && (isValidUuid(orgId) || isValidUuid(params.userId))) {
      const scope = orgId !== params.userId
        ? `organization_id.eq.${orgId}`
        : `and(user_id.eq.${params.userId},organization_id.is.null)`;

      const [kbRes, traceRes, wfRes, calRes, agRes, chRes] = await Promise.all([
        supabaseAdmin.from('knowledge_documents').select('id', { count: 'exact', head: true }).or(scope),
        isValidUuid(orgId)
          ? supabaseAdmin
              .from('ai_intelligence_traces')
              .select('id', { count: 'exact', head: true })
              .eq('organization_id', orgId)
          : Promise.resolve({ count: 0 }),
        supabaseAdmin.from('workflows').select('id', { count: 'exact', head: true }).or(scope),
        isValidUuid(orgId)
          ? supabaseAdmin
              .from('connected_accounts')
              .select('id', { count: 'exact', head: true })
              .eq('organization_id', orgId)
              .in('provider', ['google_calendar', 'microsoft_calendar'])
              .eq('status', 'connected')
          : Promise.resolve({ count: 0 }),
        supabaseAdmin
          .from('agents')
          .select('id, tone, personality_config')
          .or(scope)
          .limit(10),
        isValidUuid(orgId)
          ? supabaseAdmin
              .from('connected_accounts')
              .select('id', { count: 'exact', head: true })
              .eq('organization_id', orgId)
              .in('provider', ['whatsapp', 'instagram', 'messenger', 'sms', 'reviews', 'web'])
              .eq('status', 'connected')
          : Promise.resolve({ count: 0 }),
      ]);

      kbDocsCount = Number((kbRes as any)?.count || 0);
      traceCount = Number((traceRes as any)?.count || 0);
      workflowCount = Number((wfRes as any)?.count || 0);
      calendarCount = Number((calRes as any)?.count || 0);
      connectedChannelsCount = Number((chRes as any)?.count || 0);
      const agRows = Array.isArray((agRes as any)?.data) ? (agRes as any).data : [];
      customAgentConfigured = agRows.some(
        (a: any) => Boolean(a.tone) || (a.personality_config && Object.keys(a.personality_config).length > 0)
      );
    }

    const nameClean = (profile.businessName || '').trim().toLowerCase();
    const hasBusinessIdentity =
      Boolean(nameClean) &&
      nameClean !== 'my business' &&
      nameClean !== 'your business workspace' &&
      Boolean(profile.industryId || profile.businessType);

    const hasKnowledge =
      kbDocsCount > 0 || profile.services.length > 0 || (profile.faqs?.length || 0) > 0;

    const hasVoiceConfig = Boolean(
      customAgentConfigured ||
        profile.personalityConfig?.tone ||
        profile.customInstructions?.trim() ||
        (profile.supportedLanguages && profile.supportedLanguages.length > 0 && profile.isConfigured)
    );

    const hasTestedSandbox = traceCount > 0;
    const hasWebOrEmailReady =
      Boolean(process.env.RESEND_API_KEY && !process.env.RESEND_API_KEY.includes('your-')) ||
      connectedChannelsCount > 0 ||
      Boolean(profile.isConfigured);
    const hasWorkflow = workflowCount > 0;

    const skippedSet = new Set(setupState.dismissedSteps);
    const makeStep = (raw: Omit<SmartChecklistStep, 'status'> & { completed: boolean }): SmartChecklistStep => {
      let status: SetupStepStatus = raw.completed ? 'completed' : 'pending';
      if (!raw.completed && skippedSet.has(raw.id)) {
        status = 'skipped';
      }
      return {
        id: raw.id,
        title: raw.title,
        description: raw.description,
        ctaLabel: raw.ctaLabel,
        targetSection: raw.targetSection,
        targetRoute: raw.targetRoute,
        status,
        optional: raw.optional,
        externalNote: raw.externalNote,
      };
    };

    const steps: SmartChecklistStep[] = [
      makeStep({
        id: 'business_profile',
        title: `Confirm business details & ${intel.industryLabel} preset`,
        description: 'Select your industry, business name, hours, and timezone so AI defaults align accurately.',
        ctaLabel: 'Configure profile',
        targetSection: 'settings',
        targetRoute: '/setup/account?reopen=1',
        completed: hasBusinessIdentity,
        optional: false,
      }),
      makeStep({
        id: 'knowledge_base',
        title: 'Add services, FAQs, or scan your website',
        description: `Ground replies in real ${intel.categoryLabel.toLowerCase()} policies, pricing, and FAQs.`,
        ctaLabel: 'Open Knowledge Base',
        targetSection: 'knowledge',
        completed: hasKnowledge,
        optional: false,
      }),
      makeStep({
        id: 'ai_personality',
        title: 'Set AI personality & response languages',
        description: 'Choose brand voice, response length, emojis, and automatic multilingual behavior.',
        ctaLabel: 'Open AI Workforce',
        targetRoute: '/dashboard/workforce?view=employees',
        completed: hasVoiceConfig,
        optional: false,
      }),
      makeStep({
        id: 'sandbox_verify',
        title: 'Test realistic customer replies in AI Sandbox',
        description: 'Send a sample question in the AI Playground to inspect tone, citations, and handoff behavior.',
        ctaLabel: 'Open Sandbox',
        targetSection: 'playground',
        completed: hasTestedSandbox,
        optional: false,
      }),
      makeStep({
        id: 'live_channels',
        title: 'Activate Web Chat, Email, or Meta channels',
        description: 'Web Chat and Resend Email are ready immediately; Meta App Review is approved — connect your WhatsApp, Instagram, or Messenger account to activate.',
        ctaLabel: 'Review channels',
        targetSection: 'channels',
        completed: hasWebOrEmailReady,
        optional: false,
        externalNote: 'Connect your authorized Meta accounts in Settings (standard 24h window and template rules apply).',
      }),
      makeStep({
        id: 'automation_template',
        title: 'Review industry automation templates',
        description: `Browse pre-built ${intel.categoryLabel.toLowerCase()} automations and dry-run before activating.`,
        ctaLabel: 'Browse templates',
        targetSection: 'workflows',
        completed: hasWorkflow,
        optional: true,
      }),
    ];

    if (ent.featureFlags.google_calendar || ent.featureFlags.outlook_calendar) {
      steps.push(
        makeStep({
          id: 'calendar_sync',
          title: 'Connect calendar scheduling (Optional)',
          description: 'Built-in appointment booking works immediately; external Google OAuth verification is pending.',
          ctaLabel: 'Calendar settings',
          targetSection: 'settings',
          completed: calendarCount > 0,
          optional: true,
          externalNote: 'Built-in calendar ready now; public Google Calendar OAuth awaits Google verification.',
        })
      );
    }

    const completedCount = steps.filter((s) => s.status === 'completed').length;
    const skippedCount = steps.filter((s) => s.status === 'skipped').length;
    const totalSteps = steps.length;
    const resolvedCount = completedCount + skippedCount;
    const progressPercent = totalSteps > 0 ? Math.round((resolvedCount / totalSteps) * 100) : 100;

    return {
      organizationId: orgId,
      industryLabel: intel.industryLabel,
      categoryLabel: intel.categoryLabel,
      planId: ent.planId,
      progressPercent,
      completedCount,
      skippedCount,
      totalSteps,
      isAllDone: resolvedCount >= totalSteps,
      checklistDismissed: setupState.checklistDismissed,
      reopenedAt: setupState.reopenedAt,
      steps,
    };
  }
}
