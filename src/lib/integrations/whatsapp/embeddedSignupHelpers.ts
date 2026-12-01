/**
 * Pure validation & event-parsing helpers for official Meta WhatsApp Embedded Signup.
 * Shared across server route handlers, client hooks, and unit tests.
 */

export const ALLOWED_META_ORIGINS = new Set([
  'https://www.facebook.com',
  'https://web.facebook.com',
]);

export function isAllowedMetaOrigin(origin?: string | null): boolean {
  if (!origin || typeof origin !== 'string') return false;
  return ALLOWED_META_ORIGINS.has(origin.trim().toLowerCase());
}

export interface EmbeddedSignupFinishData {
  kind: 'finish';
  phoneNumberId?: string;
  wabaId?: string;
  businessId?: string;
}

export interface EmbeddedSignupCancelData {
  kind: 'cancel';
  currentStep?: string;
}

export interface EmbeddedSignupErrorData {
  kind: 'error';
  errorMessage?: string;
}

export type ParsedEmbeddedSignupEvent =
  | EmbeddedSignupFinishData
  | EmbeddedSignupCancelData
  | EmbeddedSignupErrorData;

/**
 * Validates and parses a window postMessage payload from Meta Embedded Signup.
 * Rejects any message not originating from facebook.com / web.facebook.com or not typed WA_EMBEDDED_SIGNUP.
 */
export function parseEmbeddedSignupMessage(
  origin: string | null | undefined,
  rawData: unknown
): ParsedEmbeddedSignupEvent | null {
  if (!isAllowedMetaOrigin(origin)) {
    return null;
  }

  let payload: any = rawData;
  if (typeof rawData === 'string') {
    try {
      payload = JSON.parse(rawData);
    } catch {
      return null;
    }
  }

  if (!payload || typeof payload !== 'object' || payload.type !== 'WA_EMBEDDED_SIGNUP') {
    return null;
  }

  const eventType = String(payload.event || '').toUpperCase();
  const data = (payload.data && typeof payload.data === 'object' ? payload.data : {}) as Record<string, any>;

  if (eventType === 'FINISH' || eventType === 'FINISH_ONLY_WABA' || eventType === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING') {
    const cleanNumeric = (val: unknown) => {
      const s = typeof val === 'string' || typeof val === 'number' ? String(val).trim() : '';
      return /^\d{5,32}$/.test(s) ? s : undefined;
    };
    return {
      kind: 'finish',
      phoneNumberId: cleanNumeric(data.phone_number_id),
      wabaId: cleanNumeric(data.waba_id),
      businessId: cleanNumeric(data.business_id),
    };
  }

  if (eventType === 'CANCEL') {
    return {
      kind: 'cancel',
      currentStep: typeof data.current_step === 'string' ? data.current_step : undefined,
    };
  }

  if (eventType === 'ERROR') {
    return {
      kind: 'error',
      errorMessage: typeof data.error_message === 'string' ? data.error_message : 'Meta Embedded Signup reported an error.',
    };
  }

  return null;
}

export function isEmbeddedSignupFrontendEnabled(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_META_EMBEDDED_SIGNUP_ENABLED === 'true' &&
      process.env.NEXT_PUBLIC_META_APP_ID?.trim() &&
      process.env.NEXT_PUBLIC_META_CONFIG_ID?.trim() &&
      !process.env.NEXT_PUBLIC_META_APP_ID.includes('your-') &&
      !process.env.NEXT_PUBLIC_META_CONFIG_ID.includes('your-')
  );
}
