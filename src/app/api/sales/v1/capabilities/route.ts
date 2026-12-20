import { NextRequest } from 'next/server';
import { checkDailyActionQuota } from '@/lib/sales/capabilityProfile';
import { requireSalesActor, handleSalesRouteError } from '@/lib/sales/routeHelpers';
import { salesOk } from '@/lib/sales/schemas';

export async function GET(req: NextRequest) {
  const isProbe = req.nextUrl.searchParams.get('probe') === '1';
  const gate = await requireSalesActor(req, {
    requiredScope: 'sales.read',
    requiredCapability: 'crm_read',
    suppressDeniedAudit: isProbe,
  });
  if (!gate.ok) return gate.response;
  const { actor } = gate;

  try {
    const quota = await checkDailyActionQuota(actor);
    const effectiveMaxDiscountBps = actor.restrictedProfile?.maxDiscountBps ?? actor.policy.maxDiscountBps;

    return salesOk(
      {
        organization_id: actor.organizationId,
        user_id: actor.userId,
        user_email: actor.userEmail ?? null,
        staff_role: actor.staffRole,
        actor_profile: actor.actorProfile,
        auth_method: actor.authMethod,
        environment: actor.policy.environment,
        policy: {
          allow_external_actions: actor.policy.allowExternalActions,
          founding100_live: actor.policy.founding100Live,
          checkout_live: actor.policy.checkoutLive,
          emergency_kill_switch: actor.policy.emergencyKillSwitch,
          autonomous_routine_crm: actor.policy.autonomousRoutineCrm,
          max_discount_bps: actor.policy.maxDiscountBps,
          default_daily_action_limit: actor.policy.defaultDailyActionLimit,
        },
        quota: {
          daily_action_mode: quota.unlimited ? 'unlimited' : 'limited',
          daily_action_limit: quota.limit,
          unlimited_daily_actions: quota.unlimited,
          used_today: quota.used,
          technical_burst_limit_per_minute: 120,
        },
        max_discount_bps: effectiveMaxDiscountBps,
        scopes: Array.from(actor.scopes),
        capabilities: actor.capabilities,
      },
      actor.requestId
    );
  } catch (err) {
    return handleSalesRouteError(err, actor.requestId);
  }
}
