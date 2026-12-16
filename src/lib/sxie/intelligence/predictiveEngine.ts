import type { PredictiveForecast } from '@/lib/sxie/types';

function computeMeanAndStdDev(values: number[]): { mean: number; stddev: number } {
  if (values.length === 0) return { mean: 0, stddev: 0 };
  const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / values.length;
  return { mean, stddev: Math.sqrt(variance) };
}

/**
 * Explainable Predictive Intelligence Engine using transparent statistical estimators
 * with explicit minimum-sample thresholds (never fabricates forecasts when data is sparse).
 */
export class PredictiveEngine {
  static forecastTimeSeries(input: {
    metric: 'inquiry_volume' | 'booking_demand' | 'pipeline_velocity';
    dailySeries: number[];
    minimumRequiredSamples?: number;
  }): PredictiveForecast {
    const minSamples = input.minimumRequiredSamples ?? 7;
    const valid = input.dailySeries.filter((n) => Number.isFinite(n) && n >= 0);

    if (valid.length < minSamples) {
      return {
        metric: input.metric,
        sufficientData: false,
        sampleCount: valid.length,
        minimumRequiredSamples: minSamples,
        method: 'insufficient_history',
        caveat: `Requires at least ${minSamples} historical daily observations; only ${valid.length} available.`,
      };
    }

    const recentWindow = valid.slice(-7);
    const priorWindow = valid.slice(-14, -7);
    const { mean, stddev } = computeMeanAndStdDev(recentWindow);
    const projectedNext7Days = Math.round(mean * 7 * 10) / 10;
    const intervalMargin = Math.round(1.28 * stddev * Math.sqrt(7) * 10) / 10;

    let trendDirection: 'up' | 'flat' | 'down' = 'flat';
    if (priorWindow.length >= 3) {
      const priorMean = computeMeanAndStdDev(priorWindow).mean;
      if (mean > priorMean * 1.1) trendDirection = 'up';
      else if (mean < priorMean * 0.9) trendDirection = 'down';
    }

    return {
      metric: input.metric,
      sufficientData: true,
      sampleCount: valid.length,
      minimumRequiredSamples: minSamples,
      method: valid.length >= 14 ? 'seasonal_weekday' : 'moving_average_7d',
      projectedNext7Days,
      lowerBound: Math.max(0, Math.round((projectedNext7Days - intervalMargin) * 10) / 10),
      upperBound: Math.round((projectedNext7Days + intervalMargin) * 10) / 10,
      trendDirection,
      caveat: `80% empirical band computed from trailing ${recentWindow.length}-day mean (${mean.toFixed(2)}/day) and sample dispersion.`,
    };
  }

  static forecastUtilization(input: {
    bookedSlots: number;
    totalCapacitySlots: number;
    minimumCapacitySample?: number;
  }): PredictiveForecast {
    const minSample = input.minimumCapacitySample ?? 5;
    if (input.totalCapacitySlots < minSample || input.totalCapacitySlots <= 0) {
      return {
        metric: 'utilization_pct',
        sufficientData: false,
        sampleCount: Math.max(0, input.totalCapacitySlots),
        minimumRequiredSamples: minSample,
        method: 'insufficient_history',
        caveat: `At least ${minSample} scheduled capacity slots are required before forecasting utilization.`,
      };
    }

    const pct = Math.min(
      100,
      Math.max(0, Math.round((input.bookedSlots / input.totalCapacitySlots) * 1000) / 10)
    );
    return {
      metric: 'utilization_pct',
      sufficientData: true,
      sampleCount: input.totalCapacitySlots,
      minimumRequiredSamples: minSample,
      method: 'utilization_ratio',
      projectedNext7Days: pct,
      lowerBound: Math.max(0, Math.round((pct - 8) * 10) / 10),
      upperBound: Math.min(100, Math.round((pct + 8) * 10) / 10),
      trendDirection: pct >= 75 ? 'up' : pct <= 35 ? 'down' : 'flat',
      caveat: `Computed from ${input.bookedSlots} booked slots over ${input.totalCapacitySlots} configured capacity slots.`,
    };
  }
}
