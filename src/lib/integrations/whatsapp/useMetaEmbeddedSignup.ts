"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { crmFetch } from '@/lib/crm/crmApi';
import { syncAccessTokenCookie } from '@/lib/auth/clientCookie';
import {
  isEmbeddedSignupFrontendEnabled,
  parseEmbeddedSignupMessage,
  type EmbeddedSignupFinishData,
} from './embeddedSignupHelpers';

interface UseMetaEmbeddedSignupOptions {
  onSuccess?: () => void | Promise<void>;
  onError?: (message: string) => void;
}

export function useMetaEmbeddedSignup(options: UseMetaEmbeddedSignupOptions = {}) {
  const [launching, setLaunching] = useState(false);
  const [sdkReady, setSdkReady] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const sessionFinishRef = useRef<EmbeddedSignupFinishData | null>(null);
  const originRef = useRef<string | null>(null);
  const cancelOrErrRef = useRef<string | null>(null);
  const pendingCodeRef = useRef<string | null>(null);
  const pendingStateRef = useRef<string | null>(null);
  const exchangeStartedRef = useRef(false);

  const enabled = isEmbeddedSignupFrontendEnabled();

  const exchangeCode = useCallback(
    async (code: string) => {
      if (exchangeStartedRef.current) return;
      exchangeStartedRef.current = true;
      setLaunching(true);
      setStatusMessage('Finalizing encrypted WhatsApp Business connection…');

      await syncAccessTokenCookie();
      const finish = sessionFinishRef.current;
      const stateToken = pendingStateRef.current;
      const res = await crmFetch<{
        success: boolean;
        displayPhoneNumber?: string | null;
        phoneNumberId?: string;
        error?: string;
      }>('/api/integrations/whatsapp/embedded-signup', {
        method: 'POST',
        credentials: 'same-origin',
        body: JSON.stringify({
          code,
          stateToken: stateToken || '',
          ...(finish?.wabaId ? { wabaId: finish.wabaId } : {}),
          ...(finish?.phoneNumberId ? { phoneNumberId: finish.phoneNumberId } : {}),
          ...(finish?.businessId ? { businessId: finish.businessId } : {}),
          ...(originRef.current ? { eventOrigin: originRef.current } : {}),
        }),
      });

      setLaunching(false);
      exchangeStartedRef.current = false;
      pendingCodeRef.current = null;
      pendingStateRef.current = null;

      if (!res.ok || !res.data?.success) {
        const msg = res.error || res.data?.error || 'Could not complete WhatsApp Embedded Signup.';
        setStatusMessage(null);
        options.onError?.(msg);
        return;
      }

      setStatusMessage(
        res.data.displayPhoneNumber
          ? `Connected WhatsApp ${res.data.displayPhoneNumber}`
          : 'WhatsApp Business Cloud API connected'
      );
      await options.onSuccess?.();
    },
    [options]
  );

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const appId = process.env.NEXT_PUBLIC_META_APP_ID!;
    const initSdk = () => {
      const FB = (window as any).FB;
      if (FB && typeof FB.init === 'function') {
        FB.init({
          appId,
          autoLogAppEvents: false,
          cookie: true,
          xfbml: false,
          version: 'v25.0',
        });
        setSdkReady(true);
      }
    };

    if ((window as any).FB) {
      initSdk();
    } else if (!document.getElementById('facebook-jssdk')) {
      (window as any).fbAsyncInit = initSdk;
      const js = document.createElement('script');
      js.id = 'facebook-jssdk';
      js.async = true;
      js.defer = true;
      js.crossOrigin = 'anonymous';
      js.src = 'https://connect.facebook.net/en_US/sdk.js';
      document.body.appendChild(js);
    }

    const onMessage = (event: MessageEvent) => {
      const parsed = parseEmbeddedSignupMessage(event.origin, event.data);
      if (!parsed) return;

      if (parsed.kind === 'finish') {
        sessionFinishRef.current = parsed;
        originRef.current = event.origin;
        if (pendingCodeRef.current && !exchangeStartedRef.current) {
          void exchangeCode(pendingCodeRef.current);
        }
      } else if (parsed.kind === 'cancel') {
        cancelOrErrRef.current = parsed.currentStep
          ? `Meta onboarding cancelled at step "${parsed.currentStep}".`
          : 'Meta onboarding was cancelled before completion.';
        setLaunching(false);
        options.onError?.(cancelOrErrRef.current);
      } else if (parsed.kind === 'error') {
        cancelOrErrRef.current = parsed.errorMessage || 'Meta onboarding error occurred.';
        setLaunching(false);
        options.onError?.(cancelOrErrRef.current);
      }
    };

    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
    };
  }, [enabled, exchangeCode, options]);

  const launch = useCallback(async () => {
    if (!enabled) {
      await syncAccessTokenCookie();
      window.location.href = '/api/meta/auth?returnTo=dashboard';
      return;
    }

    const FB = (window as any).FB;
    const configId = process.env.NEXT_PUBLIC_META_CONFIG_ID!;
    if (!FB || typeof FB.login !== 'function') {
      options.onError?.('Meta JavaScript SDK is still loading or blocked by browser privacy shields. Please retry or allow connect.facebook.net.');
      return;
    }

    sessionFinishRef.current = null;
    originRef.current = null;
    cancelOrErrRef.current = null;
    pendingCodeRef.current = null;
    pendingStateRef.current = null;
    exchangeStartedRef.current = false;
    setStatusMessage('Initializing secure Meta onboarding state…');
    setLaunching(true);

    await syncAccessTokenCookie();
    const challengeRes = await crmFetch<{ success: boolean; stateToken?: string; error?: string }>(
      '/api/integrations/whatsapp/embedded-signup',
      { method: 'GET', credentials: 'same-origin' }
    );
    if (!challengeRes.ok || !challengeRes.data?.stateToken) {
      setLaunching(false);
      setStatusMessage(null);
      options.onError?.(
        challengeRes.error || challengeRes.data?.error || 'Meta Embedded Signup is currently disabled or unavailable.'
      );
      return;
    }

    pendingStateRef.current = challengeRes.data.stateToken;
    setStatusMessage('Opening Meta WhatsApp Business onboarding…');

    FB.login(
      (response: any) => {
        const code = response?.authResponse?.code;
        if (typeof code === 'string' && code.length > 0) {
          pendingCodeRef.current = code;
          // Wait briefly if WA_EMBEDDED_SIGNUP FINISH postMessage hasn't settled yet
          setTimeout(() => {
            if (!exchangeStartedRef.current && pendingCodeRef.current) {
              void exchangeCode(pendingCodeRef.current);
            }
          }, sessionFinishRef.current ? 0 : 900);
        } else {
          setLaunching(false);
          setStatusMessage(null);
          if (!cancelOrErrRef.current) {
            options.onError?.('Meta login was cancelled or did not return an authorization code.');
          }
        }
      },
      {
        config_id: configId,
        response_type: 'code',
        override_default_response_type: true,
        extras: {
          setup: {},
          featureType: 'whatsapp_business_app_onboarding',
          sessionInfoVersion: '3',
        },
      }
    );
  }, [enabled, exchangeCode, options]);

  return {
    enabled,
    sdkReady,
    launching,
    statusMessage,
    launch,
  };
}
