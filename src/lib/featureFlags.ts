/**
 * Runtime feature flags for StarX Flow customer surfaces.
 * D-603 (Option B): Simulation-only Voice AI stays hidden in production
 * until real telephony/voice infrastructure is approved and wired.
 */
export const VOICE_AI_SIMULATION_ENABLED =
  process.env.NEXT_PUBLIC_ENABLE_VOICE_SIMULATION === 'true';
