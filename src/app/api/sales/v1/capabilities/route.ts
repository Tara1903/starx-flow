import { NextRequest } from 'next/server';
import { requireSalesActor, handleSalesRouteError } from '@/lib/sales/routeHelpers';
import { salesOk } from '@/lib/sales/schemas';

export async function GET(req: NextRequest) {
  const gate = await requireSalesActor(req, { requiredScope: 'sales.read', requiredCapability: 'crm_read' });
  if (!gate.ok) return gate.response;
  const { actor } = gate;

  try {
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
        scopes: Array.from(actor.scopes),
        capabilities: actor.capabilities,
      },
      actor.requestId
    );
  } catch (err) {
    return handleSalesRouteError(err, actor.requestId);
  }
}
