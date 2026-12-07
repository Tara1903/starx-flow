import { NextRequest } from 'next/server';
import {
  F100_ANNUAL_DISCOUNT_BPS,
  F100_MONTHLY_DISCOUNT_CAPS_BPS,
  F100_MONTHLY_DURATION_MONTHS,
  F100_TOTAL_SLOTS,
  getCampaignState,
  remainingSlots,
} from '@/lib/sales/founding100Engine';
import { handleSalesRouteError, requireSalesActor } from '@/lib/sales/routeHelpers';
import { salesOk } from '@/lib/sales/schemas';

export async function GET(req: NextRequest) {
  const gate = await requireSalesActor(req, { requiredScope: 'offers.read', requiredCapability: 'offer_preview' });
  if (!gate.ok) return gate.response;

  try {
    const campaign = await getCampaignState(gate.actor.policy.environment);
    return salesOk(
      {
        campaign_id: campaign.id,
        environment: campaign.environment,
        state: campaign.state,
        campaign_zone: campaign.campaignZone,
        starts_at: campaign.startsAt,
        ends_at: campaign.endsAt,
        total_slots: F100_TOTAL_SLOTS,
        committed_count: campaign.committedCount,
        reserved_count: campaign.reservedCount,
        remaining_slots: remainingSlots(campaign),
        policy_version: campaign.policyVersion,
        kill_switch_engaged: campaign.killSwitchEngaged || gate.actor.policy.emergencyKillSwitch,
        rules: {
          allow_addons: false,
          allow_stacking: false,
          monthly_duration_months: F100_MONTHLY_DURATION_MONTHS,
          monthly_discount_caps_bps: F100_MONTHLY_DISCOUNT_CAPS_BPS,
          annual_discount_bps: F100_ANNUAL_DISCOUNT_BPS,
        },
      },
      gate.actor.requestId
    );
  } catch (err) {
    return handleSalesRouteError(err, gate.actor.requestId);
  }
}
