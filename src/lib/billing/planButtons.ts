import {
  getPlanById,
  PLATFORM_CHANNEL_LABELS,
  type BillingCycle,
  type PaidPlanTier,
  type PlatformChannel,
} from '@/lib/plans';

export interface PlanActionMeta {
  isCurrent: boolean;
  isSamePlanDifferentCycleOrChannel: boolean;
  action: 'upgrade' | 'downgrade';
  label: string;
}

export function getSettingsPlanActionMeta(params: {
  activePlanId: string;
  activeCycle: BillingCycle;
  activeSelectedPlatform?: PlatformChannel | null;
  targetTierId: PaidPlanTier;
  targetCycle: BillingCycle;
  targetSinglePlatform: PlatformChannel;
  hasActiveCreemSub: boolean;
}): PlanActionMeta {
  const activePlan = getPlanById(params.activePlanId);
  const tier = getPlanById(params.targetTierId);
  const priceLabel = params.targetCycle === 'annual' ? `$${tier.annualPrice}/yr` : `$${tier.price}/mo`;
  const isSingleTier = params.targetTierId === 'single_platform';
  const channelSuffix = isSingleTier
    ? ` · ${PLATFORM_CHANNEL_LABELS[params.targetSinglePlatform] || params.targetSinglePlatform}`
    : '';
  const isSamePlan = activePlan.id === params.targetTierId;
  const isSameChannel = !isSingleTier || params.activeSelectedPlatform === params.targetSinglePlatform;
  const isCurrent = isSamePlan && params.activeCycle === params.targetCycle && isSameChannel;

  if (isCurrent) {
    return {
      isCurrent: true,
      isSamePlanDifferentCycleOrChannel: false,
      action: 'upgrade',
      label: `Current Plan${channelSuffix} (${priceLabel})`,
    };
  }

  if (isSamePlan) {
    const label =
      isSingleTier && !isSameChannel
        ? `Switch to ${tier.name}${channelSuffix} (${priceLabel})`
        : `Switch to ${params.targetCycle === 'annual' ? 'Annual' : 'Monthly'} (${priceLabel})`;
    return {
      isCurrent: false,
      isSamePlanDifferentCycleOrChannel: true,
      action: params.targetCycle === 'annual' ? 'upgrade' : 'downgrade',
      label,
    };
  }

  const isDowngrade = tier.price < activePlan.price;
  const action: 'upgrade' | 'downgrade' = isDowngrade ? 'downgrade' : 'upgrade';
  const verb = isDowngrade ? 'Downgrade to' : 'Upgrade to';
  return {
    isCurrent: false,
    isSamePlanDifferentCycleOrChannel: false,
    action,
    label: `${verb} ${tier.name}${channelSuffix} (${priceLabel})`,
  };
}
