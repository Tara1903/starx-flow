import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { commandOk, verifyCommandPermission } from '@/lib/command/auth';
import { IntegrationHealthService } from '@/lib/integrations/healthService';
import { getLightweightPqcReadiness } from '@/lib/crypto/pqcAgility';
import { ANDROID_RELEASE } from '@/lib/androidRelease';

export async function GET(req: NextRequest) {
  const auth = await verifyCommandPermission(req, 'infra.read', { auditDenied: false });
  if (!auth.ok) return auth.res;
  const { actor } = auth;

  const [infraHealth, incidentsRes, cronRes] = await Promise.all([
    IntegrationHealthService.getPlatformInfrastructureHealth({ probe: false }).catch(() => null),
    supabaseAdmin
      .from('platform_incidents')
      .select('id, title, subsystem, severity, status, detected_at, resolved_at')
      .order('detected_at', { ascending: false })
      .limit(20),
    supabaseAdmin
      .from('background_jobs')
      .select('id, job_type, status, updated_at')
      .order('updated_at', { ascending: false })
      .limit(15),
  ]);

  const pqc = getLightweightPqcReadiness();

  return commandOk(
    {
      runtime: {
        nodeVersion: process.version,
        environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'unknown',
        commitSha: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || null,
        pqcRuntimeSupported: pqc.hybridSignaturesReady,
        hybridAuthMode: pqc.hybridSignaturesReady ? 'hybrid_optional' : 'legacy_only',
      },
      androidRelease: {
        versionName: ANDROID_RELEASE.version,
        versionCode: ANDROID_RELEASE.versionCode,
        updatePolicy: ANDROID_RELEASE.updatePolicy,
      },
      infrastructure: infraHealth
        ? {
            summary: infraHealth.summary,
            items: infraHealth.infrastructure.map((i) => ({
              key: i.key,
              name: i.name,
              category: i.category,
              status: i.status,
              badgeLabel: i.badgeLabel,
              detail: i.detail,
            })),
          }
        : null,
      incidents: incidentsRes.error ? [] : incidentsRes.data || [],
      incidentsUnavailable: Boolean(incidentsRes.error),
      recentJobs: cronRes.error ? [] : cronRes.data || [],
      jobsUnavailable: Boolean(cronRes.error),
    },
    { correlationId: actor.correlationId, freshness: 'realtime' }
  );
}
