import { NextResponse } from 'next/server';
import { authenticateStaffRequest } from '@/lib/auth/serverAuth';
import { sanitizeClientError } from '@/lib/security/sanitizeClientError';
import {
  isPaidPlan,
  isSinglePlatformChannelAvailable,
  normalizeBillingCycle,
  normalizePlanId,
  PLATFORM_CHANNEL_LABELS,
  PLATFORM_CHANNELS,
  type PaidPlanTier,
  type PlatformChannel,
} from '@/lib/plans';
import { BillingAccessError, mutateWorkspaceSubscription } from '@/lib/billing/billingService';
import { CreemApiError } from '@/lib/billing/creemClient';
import type { SubscriptionAction } from '@/lib/billing/types';

const VALID_ACTIONS = new Set<SubscriptionAction>(['upgrade', 'downgrade', 'cancel', 'pause', 'resume']);

export async function POST(request: Request) {
  try {
    const auth = await authenticateStaffRequest(request, { requiredRole: 'admin' });
    if (!auth.authenticated) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { user, organizationId, role } = auth.session;
    if (role !== 'owner' || organizationId === user.id) {
      return NextResponse.json(
        { error: 'A workspace owner must select a verified workspace for subscription management.' },
        { status: 403 },
      );
    }

    const body: unknown = await request.json().catch(() => null);
    const bodyObj = body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};

    const action = typeof bodyObj.action === 'string' ? (bodyObj.action.trim().toLowerCase() as SubscriptionAction) : null;
    if (!action || !VALID_ACTIONS.has(action)) {
      return NextResponse.json(
        { error: 'Invalid subscription action. Expected one of: upgrade, downgrade, cancel, pause, resume.' },
        { status: 400 },
      );
    }

    let targetPlanId: PaidPlanTier | undefined;
    if (typeof bodyObj.planId === 'string') {
      const normalized = normalizePlanId(bodyObj.planId);
      if (!isPaidPlan(normalized)) {
        return NextResponse.json({ error: 'Target plan must be single_platform, starter, growth, or pro.' }, { status: 400 });
      }
      targetPlanId = normalized as PaidPlanTier;
    }

    const billingCycle = typeof bodyObj.billingCycle === 'string'
      ? normalizeBillingCycle(bodyObj.billingCycle)
      : undefined;
    let selectedPlatform: PlatformChannel | undefined;
    if (typeof bodyObj.selectedPlatform === 'string' && bodyObj.selectedPlatform.trim()) {
      const rawPlatform = bodyObj.selectedPlatform.trim().toLowerCase();
      if (!PLATFORM_CHANNELS.includes(rawPlatform as PlatformChannel)) {
        return NextResponse.json(
          { error: 'Select one valid communication platform (whatsapp, instagram, messenger, email, or web_chat).' },
          { status: 400 },
        );
      }
      selectedPlatform = rawPlatform as PlatformChannel;
      if (targetPlanId === 'single_platform' && !isSinglePlatformChannelAvailable(selectedPlatform)) {
        return NextResponse.json(
          {
            error: `${PLATFORM_CHANNEL_LABELS[selectedPlatform]} is awaiting Meta provider approval and cannot be selected for Single Platform yet.`,
          },
          { status: 409 },
        );
      }
    }
    const cancelMode = bodyObj.cancelMode === 'immediate' ? 'immediate' : 'scheduled';

    const result = await mutateWorkspaceSubscription({
      action,
      actor: {
        userId: user.id,
        email: user.email || '',
        organizationId,
        role,
      },
      targetPlanId,
      billingCycle,
      selectedPlatform,
      cancelMode,
    });

    return NextResponse.json(result);
  } catch (err: unknown) {
    if (err instanceof BillingAccessError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    if (err instanceof CreemApiError) {
      return NextResponse.json(
        { error: sanitizeClientError(err, 'Failed to update subscription') },
        { status: err.status >= 400 && err.status < 600 ? err.status : 502 },
      );
    }
    console.error('[Creem Subscription Mutation Error]:', err);
    return NextResponse.json(
      { error: sanitizeClientError(err, 'Failed to update subscription') },
      { status: 500 },
    );
  }
}
