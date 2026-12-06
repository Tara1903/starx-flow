/**
 * Global Infrastructure Capacity Manager (v1.0.0)
 * Separates customer commercial entitlements from global provider/infra capacity.
 * Implements Section 16 utilization thresholds and P0-P4 workload priorities.
 */

export type WorkloadPriority = 'P0' | 'P1' | 'P2' | 'P3' | 'P4';

export type InfraThresholdState =
  | 'normal' // < 50%
  | 'monitoring' // 50-70%
  | 'scaling_prep' // 70-85%
  | 'capacity_intervention' // 85-95%
  | 'emergency'; // > 95%

export function classifyInfraUtilization(utilizationPct: number): InfraThresholdState {
  if (utilizationPct >= 95) return 'emergency';
  if (utilizationPct >= 85) return 'capacity_intervention';
  if (utilizationPct >= 70) return 'scaling_prep';
  if (utilizationPct >= 50) return 'monitoring';
  return 'normal';
}

export function shouldAllowWorkload(
  priority: WorkloadPriority,
  utilizationPct: number,
): { allowed: boolean; action: 'process' | 'queue' | 'throttle' } {
  const state = classifyInfraUtilization(utilizationPct);
  // P0 (Auth, billing, security, verified webhooks) & P1 (Live conversations & human support)
  // are never blocked by non-critical capacity thresholds.
  if (priority === 'P0' || priority === 'P1') {
    return { allowed: true, action: 'process' };
  }
  if (state === 'emergency') {
    if (priority === 'P4' || priority === 'P3') {
      return { allowed: false, action: 'throttle' };
    }
    return { allowed: true, action: 'queue' };
  }
  if (state === 'capacity_intervention' && priority === 'P4') {
    return { allowed: false, action: 'throttle' };
  }
  return { allowed: true, action: 'process' };
}
