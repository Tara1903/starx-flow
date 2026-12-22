import { NextRequest, NextResponse } from 'next/server';
import { BusinessProfileService } from '@/lib/ai/businessProfileService';
import { supabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';
import { isValidUuid, lookupExistingOrganizationId } from '@/lib/crm/organizationHelper';
import { isWidgetOriginPermitted } from '@/lib/chat/widgetCors';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const organizationId = searchParams.get('organizationId') || searchParams.get('businessId') || 'default-org';

    const profile = await BusinessProfileService.getProfile(organizationId);
    const hoursStatus = BusinessProfileService.isWithinBusinessHours(profile);

    let customGreeting: string | null = null;
    let orgRowSettings: Record<string, unknown> = {};
    if (isSupabaseAdminConfigured && isValidUuid(organizationId)) {
      const orgId = (await lookupExistingOrganizationId(organizationId, organizationId)) || organizationId;
      const { data: orgRow } = await supabaseAdmin
        .from('organizations')
        .select('settings')
        .eq('id', orgId)
        .maybeSingle();
      orgRowSettings = ((orgRow as any)?.settings || {}) as Record<string, unknown>;
      if (orgRowSettings.widgetGreeting) {
        customGreeting = String(orgRowSettings.widgetGreeting);
      }
    }

    // Return sanitized public widget configuration without secrets
    const publicConfig = {
      organizationId: profile.organizationId,
      businessName: profile.businessName,
      businessType: profile.businessType,
      description: profile.description,
      location: profile.location,
      isOpen: hoursStatus.isOpen,
      hoursToday: hoursStatus.hoursToday,
      timezone: profile.timezone,
      services: (profile.services || []).map((s) => ({
        id: s.id,
        name: s.name,
        priceEur: s.priceEur ?? s.price,
        currency: s.currency || 'EUR',
        durationMinutes: s.durationMinutes,
      })),
      supportedLanguages: profile.supportedLanguages,
      personalityTone: profile.personalityConfig?.tone || 'professional',
      multilingualMode: profile.personalityConfig?.multilingualMode || 'auto_match',
      isConfigured: profile.isConfigured ?? false,
      voiceChatComingSoon: true,
      greetingMessage:
        customGreeting ||
        profile.personalityConfig?.preferredGreeting ||
        `Hello! Welcome to ${profile.businessName}. How can our 24/7 AI Receptionist assist you today?`,
    };

    const allowedOrigins = (orgRowSettings?.allowedWidgetOrigins);
    const reqOrigin = req.headers.get('origin');
    const corsOut: Record<string, string> = {
      'Cache-Control': 'public, max-age=60, s-maxage=300',
      Vary: 'Origin',
    };
    if (Array.isArray(allowedOrigins) && allowedOrigins.length > 0) {
      const candidate = reqOrigin || req.headers.get('referer') || '';
      const ok = !candidate || isWidgetOriginPermitted(candidate, allowedOrigins);
      if (!ok) {
        return NextResponse.json({ error: 'Widget origin not authorized for this workspace.' }, { status: 403, headers: { Vary: 'Origin' } });
      }
      if (reqOrigin && isWidgetOriginPermitted(reqOrigin, allowedOrigins)) {
        corsOut['Access-Control-Allow-Origin'] = reqOrigin;
      }
    } else {
      // Preserve existing legitimate public widget embeds that have not yet configured an allowlist
      corsOut['Access-Control-Allow-Origin'] = '*';
    }

    return NextResponse.json(publicConfig, {
      status: 200,
      headers: corsOut,
    });
  } catch (err: any) {
    console.error('[API /api/chat/config GET error]:', err);
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}
