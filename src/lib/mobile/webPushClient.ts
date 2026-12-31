'use client';

import { crmFetch } from '@/lib/crm/crmApi';

const STORAGE_KEY = 'starx_web_push_token_v1';

interface PublicFirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  messagingSenderId: string;
  appId: string;
  vapidKey: string;
}

export type WebPushStatus =
  | 'unsupported'
  | 'not_configured'
  | 'denied'
  | 'enabled'
  | 'disabled';

let cachedConfigPromise: Promise<PublicFirebaseWebConfig | null> | null = null;
let foregroundSubscribed = false;

export function isWebPushSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    (window.isSecureContext || window.location.hostname === 'localhost')
  );
}

export async function getWebPushConfig(): Promise<PublicFirebaseWebConfig | null> {
  if (!cachedConfigPromise) {
    cachedConfigPromise = fetch('/api/notifications/web-push', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) {
          cachedConfigPromise = null;
          return null;
        }
        const json = (await res.json()) as { enabled?: boolean; config?: PublicFirebaseWebConfig | null };
        if (json.enabled && json.config) return json.config;
        cachedConfigPromise = null;
        return null;
      })
      .catch(() => {
        cachedConfigPromise = null;
        return null;
      });
  }
  return cachedConfigPromise;
}

export function getSavedWebPushToken(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export async function getWebPushStatus(): Promise<WebPushStatus> {
  if (!isWebPushSupported()) return 'unsupported';
  const config = await getWebPushConfig();
  if (!config) return 'not_configured';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission === 'granted' && getSavedWebPushToken()) return 'enabled';
  return 'disabled';
}

function describeBrowser(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent;
  if (/Edg\//.test(ua)) return 'Edge Browser';
  if (/Chrome\//.test(ua)) return 'Chrome Browser';
  if (/Firefox\//.test(ua)) return 'Firefox Browser';
  if (/Safari\//.test(ua)) return 'Safari Browser';
  return 'Web Browser';
}

export async function enableWebPushNotifications(): Promise<{
  ok: boolean;
  status: WebPushStatus;
  error?: string;
}> {
  if (!isWebPushSupported()) {
    return { ok: false, status: 'unsupported', error: 'Browser notifications are not supported here.' };
  }

  const config = await getWebPushConfig();
  if (!config) {
    return {
      ok: false,
      status: 'not_configured',
      error: 'Web Push is not configured yet (add NEXT_PUBLIC_FIREBASE_* web config & VAPID key).',
    };
  }

  const permission =
    Notification.permission === 'default'
      ? await Notification.requestPermission()
      : Notification.permission;

  if (permission !== 'granted') {
    return {
      ok: false,
      status: permission === 'denied' ? 'denied' : 'disabled',
      error: 'Notifications are blocked in your browser settings.',
    };
  }

  try {
    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
      scope: '/',
    });
    await navigator.serviceWorker.ready;

    // Lazy dynamic import keeps the Firebase Web SDK out of marketing pages & initial dashboard bundle.
    const [{ initializeApp, getApps }, { getMessaging, getToken, onMessage, isSupported }] =
      await Promise.all([import('firebase/app'), import('firebase/messaging')]);

    const supported = await isSupported();
    if (!supported) {
      return { ok: false, status: 'unsupported', error: 'Push messaging is unavailable in this browser.' };
    }

    const app = getApps().length > 0 ? getApps()[0] : initializeApp(config);
    const messaging = getMessaging(app);

    const token = await getToken(messaging, {
      vapidKey: config.vapidKey,
      serviceWorkerRegistration: registration,
    });
    if (!token) {
      return { ok: false, status: 'disabled', error: 'Could not obtain a browser push token.' };
    }

    const saveRes = await crmFetch<{ success?: boolean; error?: string }>('/api/notifications/web-push', {
      method: 'POST',
      body: JSON.stringify({ token, deviceLabel: describeBrowser() }),
    });
    if (!saveRes.ok) {
      return { ok: false, status: 'disabled', error: saveRes.error || 'Could not save browser notification token.' };
    }

    try {
      window.localStorage.setItem(STORAGE_KEY, token);
    } catch {
      // Non-fatal
    }

    if (!foregroundSubscribed) {
      foregroundSubscribed = true;
      onMessage(messaging, () => {
        window.dispatchEvent(new CustomEvent('starx:web-push'));
      });
    }

    return { ok: true, status: 'enabled' };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to enable browser notifications.';
    return { ok: false, status: 'disabled', error: message };
  }
}

export async function disableWebPushNotifications(): Promise<{
  ok: boolean;
  status: WebPushStatus;
  error?: string;
}> {
  const token = getSavedWebPushToken();
  if (token) {
    const delRes = await crmFetch<{ success?: boolean; error?: string }>('/api/notifications/web-push', {
      method: 'DELETE',
      body: JSON.stringify({ token }),
    }).catch(() => null);
    if (!delRes || !delRes.ok) {
      return {
        ok: false,
        status: 'enabled',
        error: delRes?.error || 'Could not revoke browser notification token. Please try again.',
      };
    }
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Non-fatal
    }
  }
  const config = await getWebPushConfig();
  return { ok: true, status: config ? 'disabled' : 'not_configured' };
}
