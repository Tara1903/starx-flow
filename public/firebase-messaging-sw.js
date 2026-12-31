/* StarX Flow — FCM Web Push Service Worker (zero external CDN scripts, CSP-safe) */

function resolveSafeSameOriginPath(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return '/dashboard';
  try {
    const parsed = new URL(rawUrl, self.location.origin);
    if (parsed.origin === self.location.origin && parsed.pathname.startsWith('/')) {
      return parsed.pathname + parsed.search;
    }
  } catch {
    // Ignore malformed link and fall back safely
  }
  return '/dashboard';
}

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }

  const notif =
    payload && payload.notification !== null && typeof payload.notification === 'object'
      ? payload.notification
      : {};
  const data =
    payload && payload.data !== null && typeof payload.data === 'object' ? payload.data : {};
  const fcmOpts =
    payload && payload.fcmOptions !== null && typeof payload.fcmOptions === 'object'
      ? payload.fcmOptions
      : payload && payload.fcm_options !== null && typeof payload.fcm_options === 'object'
        ? payload.fcm_options
        : {};

  const title = String(notif.title || data.title || 'StarX Flow').slice(0, 120);
  const body = String(notif.body || data.body || 'New workspace activity.').slice(0, 240);
  const targetPath = resolveSafeSameOriginPath(fcmOpts.link || data.webLink || '/dashboard');
  const tag = String(notif.tag || data.alertId || 'starx-flow-alert').slice(0, 120);

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/logo.svg',
      badge: '/logo.svg',
      tag,
      data: { url: targetPath },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = resolveSafeSameOriginPath(event.notification?.data?.url || '/dashboard');
  const absoluteTarget = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        let sameOrigin = false;
        try {
          sameOrigin = new URL(client.url).origin === self.location.origin;
        } catch {
          sameOrigin = false;
        }
        if (sameOrigin && 'focus' in client) {
          client.focus();
          if ('navigate' in client) {
            return client.navigate(absoluteTarget);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(absoluteTarget);
      }
      return undefined;
    })
  );
});
