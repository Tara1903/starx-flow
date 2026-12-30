'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, AlertTriangle, CheckCheck, Info, ShieldAlert } from 'lucide-react';
import { crmFetch } from '@/lib/crm/crmApi';
import { cn } from '@/lib/utils';
import { useOptionalWorkspaceContext } from '@/components/workspace/WorkspaceContextProvider';
import {
  disableWebPushNotifications,
  enableWebPushNotifications,
  getWebPushStatus,
  type WebPushStatus,
} from '@/lib/mobile/webPushClient';
import type { UnifiedNotificationItem } from '@/app/api/notifications/route';

export function NotificationBell() {
  const router = useRouter();
  const wsCtx = useOptionalWorkspaceContext();
  const canMutateNotifications =
    wsCtx?.scope?.role === 'owner' || wsCtx?.scope?.role === 'admin';
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [items, setItems] = useState<UnifiedNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pushStatus, setPushStatus] = useState<WebPushStatus | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const reqGenRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const loadNotifications = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const myGen = ++reqGenRef.current;

    setLoading(true);
    setActionError(null);
    const res = await crmFetch<{
      success: boolean;
      notifications?: UnifiedNotificationItem[];
      counts?: { unread: number; approvals: number };
    }>('/api/notifications', { cache: 'no-store', signal: controller.signal });

    if (myGen !== reqGenRef.current || controller.signal.aborted) return;

    if (res.ok && res.data) {
      const list = Array.isArray(res.data.notifications) ? res.data.notifications : [];
      const unread = Number(res.data.counts?.unread ?? 0);
      const approvals = Number(res.data.counts?.approvals ?? 0);
      setItems(list);
      setUnreadCount(unread);
      window.dispatchEvent(
        new CustomEvent('starx:notification-counts', { detail: { unread, approvals } })
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadNotifications();
    const onWorkspaceChanged = () => {
      abortRef.current?.abort();
      reqGenRef.current += 1;
      setItems([]);
      setUnreadCount(0);
      setActionError(null);
      void loadNotifications();
    };
    window.addEventListener('starx:workspace-changed', onWorkspaceChanged);
    return () => {
      abortRef.current?.abort();
      window.removeEventListener('starx:workspace-changed', onWorkspaceChanged);
    };
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return;
    void loadNotifications();
    void getWebPushStatus().then(setPushStatus);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [open, loadNotifications]);

  const markRead = async (item: UnifiedNotificationItem) => {
    setActionError(null);
    if (canMutateNotifications && (item.source === 'autopilot' || item.source === 'insight')) {
      const res = await crmFetch('/api/notifications', {
        method: 'PATCH',
        body: JSON.stringify({ action: 'mark_read', source: item.source, entityId: item.entityId }),
      });
      if (!res.ok) {
        if (res.status === 403) {
          setOpen(false);
          router.push(item.href);
          return;
        }
        setActionError(res.error || 'Could not update notification.');
        return;
      }
    }
    setOpen(false);
    router.push(item.href);
    void loadNotifications();
  };

  useEffect(() => {
    const onPush = () => void loadNotifications();
    window.addEventListener('starx:web-push', onPush);
    return () => window.removeEventListener('starx:web-push', onPush);
  }, [loadNotifications]);

  const toggleBrowserAlerts = async () => {
    setActionError(null);
    setPushBusy(true);
    try {
      if (pushStatus === 'enabled') {
        const res = await disableWebPushNotifications();
        setPushStatus(res.status);
      } else {
        const res = await enableWebPushNotifications();
        setPushStatus(res.status);
        if (!res.ok && res.error) setActionError(res.error);
      }
    } finally {
      setPushBusy(false);
    }
  };

  const markAllRead = async () => {
    setActionError(null);
    const res = await crmFetch('/api/notifications', {
      method: 'PATCH',
      body: JSON.stringify({ action: 'mark_all_read' }),
    });
    if (!res.ok) {
      setActionError(res.error || 'Could not mark notices as read.');
      return;
    }
    void loadNotifications();
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid="topbar-notifications-btn"
        className="relative inline-flex items-center justify-center w-9 h-9 sm:w-8 sm:h-8 rounded-lg bg-surface hover:bg-raised border border-divider text-ink-secondary hover:text-ink transition-colors cursor-pointer"
      >
        <Bell className="w-3.5 h-3.5" strokeWidth={1.65} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-state-error-ink text-on-action text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Workspace notifications"
          className="absolute right-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-2rem)] rounded-2xl border border-divider-strong bg-overlay shadow-[var(--sx-overlay-shadow)] overflow-hidden z-50"
        >
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-divider bg-canvas-alt">
            <p className="text-xs font-semibold text-ink">Notifications</p>
            <div className="flex items-center gap-2">
              {canMutateNotifications && items.some((i) => i.source === 'autopilot' && !i.read) && (
                <button
                  type="button"
                  onClick={() => void markAllRead()}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-secondary hover:text-ink cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark notices read
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push('/dashboard/autopilot?tab=approvals');
                }}
                className="text-[11px] font-medium text-selected hover:underline cursor-pointer"
              >
                Approvals
              </button>
            </div>
          </div>

          {actionError && (
            <p role="alert" className="px-3.5 py-2 text-[11px] text-state-error-ink bg-state-error/10 border-b border-divider">
              {actionError}
            </p>
          )}

          <div className="max-h-80 overflow-y-auto divide-y divide-divider">
            {loading && items.length === 0 ? (
              <p className="text-xs text-ink-muted py-6 text-center">Loading notifications...</p>
            ) : items.length === 0 ? (
              <p className="text-xs text-ink-muted py-6 text-center">You are all caught up.</p>
            ) : (
              items.map((item) => {
                const Icon =
                  item.severity === 'critical'
                    ? ShieldAlert
                    : item.severity === 'warning'
                      ? AlertTriangle
                      : Info;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void markRead(item)}
                    className={cn(
                      'w-full text-left px-3.5 py-3 flex items-start gap-2.5 hover:bg-raised transition-colors cursor-pointer',
                      !item.read && 'bg-selected-surface/25'
                    )}
                  >
                    <Icon
                      className={cn(
                        'w-4 h-4 mt-0.5 shrink-0',
                        item.severity === 'critical'
                          ? 'text-state-error-ink'
                          : item.severity === 'warning'
                            ? 'text-state-warning-ink'
                            : 'text-state-info-ink'
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-ink truncate">{item.title}</p>
                      <p className="text-[11px] text-ink-muted line-clamp-2 mt-0.5">{item.body}</p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {pushStatus && pushStatus !== 'unsupported' && (
            <div className="flex items-center justify-between px-3.5 py-2.5 border-t border-divider bg-canvas-alt">
              <span className="text-[11px] text-ink-muted">
                {pushStatus === 'enabled'
                  ? 'Browser alerts active'
                  : pushStatus === 'denied'
                    ? 'Browser alerts blocked'
                    : pushStatus === 'not_configured'
                      ? 'Browser push pending setup'
                      : 'Get desktop/web alerts'}
              </span>
              {pushStatus !== 'denied' && pushStatus !== 'not_configured' && (
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={() => void toggleBrowserAlerts()}
                  className="text-[11px] font-medium text-selected hover:underline disabled:opacity-50 cursor-pointer"
                >
                  {pushBusy ? 'Updating...' : pushStatus === 'enabled' ? 'Disable' : 'Enable'}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
