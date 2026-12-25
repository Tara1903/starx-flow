import { create } from 'zustand';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { useAuthStore } from './authStore';
import { crmFetch, resolveClientOrganizationId } from '../lib/crm/crmApi';
import { createIdempotencyKey } from '../lib/idempotency';

// Tracks in-flight message sends to prevent duplicate DB inserts on accidental double-submits/retries
const inFlightMessageSends = new Set<string>();

const dashboardSections = [
  'overview', 'conversations', 'crm', 'calendar', 'orders', 'knowledge', 'tasks',
  'team', 'workflows', 'playground', 'analytics', 'channels', 'settings',
  'workflow_editor', 'agents', 'voice', 'os', 'sales',
] as const;
export type DashboardSection = typeof dashboardSections[number];

export function restoreDashboardSection() {
  const params = new URLSearchParams(window.location.search);
  const section = dashboardSections.find(value => value === params.get('section')) || 'overview';
  if (section === 'workflow_editor') {
    useAuthStore.setState({ selectedWorkflowId: params.get('workflow') });
  }
  const conversationId = params.get('conversationId');
  useDashboardStore.setState({
    activeSection: section,
    ...(section === 'conversations' && conversationId ? { selectedConversationId: conversationId } : {}),
  });
}

export interface MessageDeliveryInfo {
  attempted: boolean;
  success: boolean;
  channel?: string;
  externalMessageId?: string;
  error?: string;
}

export interface MessageAttachment {
  type: 'image' | 'audio' | 'document' | 'video' | 'location';
  url: string;
  mimeType?: string;
  fileName?: string;
}

export interface Message {
  id: string;
  sender: 'user' | 'ai' | 'human';
  text: string;
  timestamp: string;
  db_id?: string;
  conversation_id?: string;
  direction?: 'inbound' | 'outbound';
  status?: 'sending' | 'sent' | 'delayed' | 'delivered' | 'bounced' | 'read' | 'failed';
  email_message_id?: string | null;
  external_message_id?: string | null;
  reply_to_external_id?: string | null;
  error_code?: string | null;
  error_message?: string | null;
  attachments?: MessageAttachment[];
  is_internal?: boolean;
  delivery?: MessageDeliveryInfo | null;
}

export interface ConversationThread {
  id: string;
  customerName: string;
  channel: 'WhatsApp' | 'Instagram' | 'SMS' | 'Email' | 'Web' | string;
  status: 'active' | 'resolved' | 'needs_attention' | string;
  control_mode?: 'ai' | 'human';
  lastMessage: string;
  lastMessageAt: string;
  unread: boolean;
  messages: Message[];
  db_id?: string;
  lead_id?: string;
  organization_id?: string | null;
  lead?: any; // To store full lead info for CustomerProfile
  assigned_to?: string | null;
  priority?: 'low' | 'medium' | 'high' | 'urgent';
}

export interface ActivityFeedEntry {
  id: string;
  channel: 'WhatsApp' | 'Instagram' | 'SMS' | 'Reviews' | 'Web' | 'Email';
  type: 'success' | 'warning' | 'error' | 'info';
  message: string;
  timeAgo: string;
  timestamp: string;
}

export interface SmartNudge {
  id: string;
  type: 'warning' | 'info' | 'success';
  message: string;
  ctaText: string;
  ctaSection: DashboardSection;
}

interface DashboardState {
  activeSection: DashboardSection;
  conversations: ConversationThread[];
  selectedConversationId: string | null;
  activityFeed: ActivityFeedEntry[];
  smartNudges: SmartNudge[];
  isSidebarCollapsed: boolean;
  isLoading: boolean;
  subscriptionActive: boolean;
  isInternalMode: boolean;
  collisionWarning: { isCollision: boolean; activeViewers: string[] } | null;

  // Actions
  setActiveSection: (section: DashboardSection) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  selectConversation: (id: string | null) => void;
  setIsInternalMode: (mode: boolean) => void;
  toggleInternalMode: () => void;
  setCollisionWarning: (warning: { isCollision: boolean; activeViewers: string[] } | null) => void;
  setConversationPriority: (threadId: string, priority: 'low' | 'medium' | 'high' | 'urgent') => Promise<void>;
  setConversationAssignee: (threadId: string, assignedTo: string | null) => Promise<void>;
  toggleThreadControlMode: (threadId: string, controlMode: 'ai' | 'human', status?: string) => Promise<void>;
  sendMessageToThread: (
    threadId: string,
    text: string,
    sender: 'user' | 'ai' | 'human',
    isInternal?: boolean,
    options?: {
      inReplyTo?: string;
      templateName?: string;
      templateLanguage?: string;
      useHumanAgentTag?: boolean;
    }
  ) => Promise<{ deliveredToCustomer?: boolean; delivery?: MessageDeliveryInfo | null } | void>;
  toggleThreadStatus: (threadId: string, status: string) => void;
  markThreadRead: (threadId: string) => void;
  addActivityEntry: (entry: Omit<ActivityFeedEntry, 'id' | 'timestamp' | 'timeAgo'>) => void;
  dismissNudge: (id: string) => void;
  resetDashboardStore: () => void;
  
  // Realtime & DB
  fetchInboxData: () => Promise<void>;
  subscribeToInbox: (organizationId?: string | null) => void;
  unsubscribeFromInbox: () => void;
}

const formatTime = (isoString: string) => {
  if (!isoString) return '';
  const date = new Date(isoString);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const INITIAL_NUDGES: SmartNudge[] = [];

const SAMPLE_CONVERSATIONS: ConversationThread[] = [];
const SAMPLE_ACTIVITY_FEED: ActivityFeedEntry[] = [];

let realtimeSubscription: any = null;
let inboxPollingInterval: ReturnType<typeof setInterval> | null = null;
let inboxDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let inboxVisibilityListener: (() => void) | null = null;
let inboxRealtimeSubscribed = false;
let inboxSubscribedOrgId: string | null = null;
let inboxFetchInFlight = false;
let inboxFetchGen = 0;
let inboxFetchAbort: AbortController | null = null;
let inboxSubscriptionGen = 0;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const useDashboardStore = create<DashboardState>((set, get) => ({
  activeSection: 'overview',
  conversations: [],
  selectedConversationId: null,
  activityFeed: [],
  smartNudges: INITIAL_NUDGES,
  isSidebarCollapsed: false,
  isLoading: false,
  subscriptionActive: false,
  isInternalMode: false,
  collisionWarning: null,

  setActiveSection: (section) => {
    if (typeof window !== 'undefined' && window.location.pathname === '/dashboard') {
      const url = new URL(window.location.href);
      if (section === 'overview') url.searchParams.delete('section');
      else url.searchParams.set('section', section);
      const workflow = section === 'workflow_editor' && useAuthStore.getState().selectedWorkflowId;
      if (workflow) url.searchParams.set('workflow', workflow);
      else url.searchParams.delete('workflow');
      if (url.href !== window.location.href) window.history.pushState(null, '', url);
    }
    set({ activeSection: section });
  },
  setSidebarCollapsed: (collapsed) => set({ isSidebarCollapsed: collapsed }),
  setIsInternalMode: (mode) => set({ isInternalMode: mode }),
  toggleInternalMode: () => set((state) => ({ isInternalMode: !state.isInternalMode })),
  setCollisionWarning: (warning) => set({ collisionWarning: warning }),
  
  selectConversation: async (id) => {
    set({ selectedConversationId: id, collisionWarning: null, isInternalMode: false });
    if (id) {
      const prevConversations = get().conversations;
      set((state) => ({
        conversations: state.conversations.map((c) =>
          c.id === id ? { ...c, unread: false } : c
        )
      }));
      const user = useAuthStore.getState().user;
      if (user) {
        const res = await crmFetch(`/api/conversations/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ unreadCount: 0 }),
        });
        if (!res.ok) {
          set({ conversations: prevConversations });
        }
      }
    }
  },

  setConversationPriority: async (threadId, priority) => {
    const prevConversations = get().conversations;
    set((state) => ({
      conversations: state.conversations.map((c) =>
        c.id === threadId ? { ...c, priority } : c
      )
    }));
    const res = await crmFetch(`/api/conversations/${threadId}`, {
      method: 'PATCH',
      body: JSON.stringify({ priority }),
    });
    if (!res.ok) {
      // MEDIUM-7 fix: Revert optimistic state instead of bypassing API checks via direct browser DB mutation
      set({ conversations: prevConversations });
    }
  },

  setConversationAssignee: async (threadId, assignedTo) => {
    const prevConversations = get().conversations;
    set((state) => ({
      conversations: state.conversations.map((c) =>
        c.id === threadId ? { ...c, assigned_to: assignedTo } : c
      )
    }));
    const res = await crmFetch(`/api/conversations/${threadId}`, {
      method: 'PATCH',
      body: JSON.stringify({ assignedTo }),
    });
    if (!res.ok) {
      set({ conversations: prevConversations });
    }
  },

  toggleThreadControlMode: async (threadId, controlMode, status) => {
    const prevConversations = get().conversations;
    set((state) => ({
      conversations: state.conversations.map((c) =>
        c.id === threadId ? { ...c, control_mode: controlMode, ...(status ? { status } : {}) } : c
      )
    }));
    const res = await crmFetch(`/api/conversations/${threadId}`, {
      method: 'PATCH',
      body: JSON.stringify({ controlMode, ...(status ? { status } : {}) }),
    });
    if (!res.ok) {
      set({ conversations: prevConversations });
    }
  },

  sendMessageToThread: async (threadId, text, sender, isInternal = false, options) => {
    const user = useAuthStore.getState().user;
    if (!user) return;

    const trimmed = text.trim() || (options?.templateName ? `[Template: ${options.templateName}]` : '');
    if (!trimmed) return;
    const dedupKey = `${threadId}:${sender}:${isInternal ? '1' : '0'}:${trimmed}:${options?.templateName || ''}`;
    if (inFlightMessageSends.has(dedupKey)) return;
    inFlightMessageSends.add(dedupKey);

    try {
      const apiRes = await crmFetch<{
        success: boolean;
        message?: any;
        deliveredToCustomer?: boolean;
        delivery?: MessageDeliveryInfo | null;
      }>(`/api/conversations/${threadId}/messages`, {
        method: 'POST',
        idempotencyKey: createIdempotencyKey('inbox-msg'),
        body: JSON.stringify({
          role: sender,
          content: trimmed,
          isInternal,
          agentName: user.name || user.email || 'Operator',
          ...(options?.inReplyTo ? { inReplyTo: options.inReplyTo } : {}),
          ...(options?.templateName ? { templateName: options.templateName } : {}),
          ...(options?.templateLanguage ? { templateLanguage: options.templateLanguage } : {}),
          ...(options?.useHumanAgentTag ? { useHumanAgentTag: true } : {}),
        }),
      });

      let newMessage: Message | null = null;
      let deliveryInfo: MessageDeliveryInfo | null = null;
      let deliveredToCustomer = false;

      if (apiRes.ok && apiRes.data?.message) {
        const srv = apiRes.data.message;
        deliveryInfo = apiRes.data.delivery || null;
        deliveredToCustomer = Boolean(apiRes.data.deliveredToCustomer);
        newMessage = {
          id: srv.id,
          db_id: srv.id,
          sender: srv.role as any,
          text: srv.content,
          timestamp: formatTime(srv.created_at),
          status: srv.status || (deliveredToCustomer ? 'sent' : 'failed'),
          external_message_id: srv.external_message_id || deliveryInfo?.externalMessageId || null,
          reply_to_external_id: srv.reply_to_external_id || options?.inReplyTo || null,
          error_code: srv.error_code || null,
          error_message: srv.error_message || deliveryInfo?.error || null,
          attachments: Array.isArray(srv.attachments) ? srv.attachments : [],
          is_internal: Boolean(srv.is_internal ?? isInternal),
          delivery: deliveryInfo,
        };
      } else {
        // MEDIUM-7 fix: Surface API failure honestly instead of bypassing server checks or fabricating sent status
        throw new Error(apiRes.error || 'Message could not be sent.');
      }

      set((state) => {
        const updatedConversations = state.conversations.map((c) => {
          if (c.id === threadId && newMessage) {
            if (c.messages.some(m => m.id === newMessage!.id)) return c;
            return {
              ...c,
              messages: [...c.messages, newMessage],
              lastMessage: isInternal ? c.lastMessage : trimmed,
              lastMessageAt: isInternal ? c.lastMessageAt : 'Just now',
              unread: sender === 'user' ? true : c.unread
            };
          }
          return c;
        });
        return { conversations: updatedConversations };
      });

      return { deliveredToCustomer, delivery: deliveryInfo };
    } finally {
      inFlightMessageSends.delete(dedupKey);
    }
  },

  toggleThreadStatus: async (threadId, status) => {
    const user = useAuthStore.getState().user;
    if (!user) return;

    const prevConversations = get().conversations;
    set((state) => ({
      conversations: state.conversations.map((c) =>
        c.id === threadId ? { ...c, status } : c
      )
    }));

    const res = await crmFetch(`/api/conversations/${threadId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      set({ conversations: prevConversations });
    }
  },

  markThreadRead: async (threadId) => {
    const user = useAuthStore.getState().user;
    if (!user) return;
    const prevConversations = get().conversations;
    set((state) => ({
      conversations: state.conversations.map((c) =>
        c.id === threadId ? { ...c, unread: false } : c
      )
    }));
    const res = await crmFetch(`/api/conversations/${threadId}`, {
      method: 'PATCH',
      body: JSON.stringify({ unreadCount: 0 }),
    });
    if (!res.ok) {
      set({ conversations: prevConversations });
    }
  },

  addActivityEntry: (entry) => {
    const newEntry: ActivityFeedEntry = {
      ...entry,
      id: `act-${Date.now()}`,
      timeAgo: 'Just now',
      timestamp: new Date().toISOString()
    };
    set((state) => ({
      activityFeed: [newEntry, ...state.activityFeed].slice(0, 50)
    }));
  },

  dismissNudge: (id) => {
    set((state) => ({
      smartNudges: state.smartNudges.filter((n) => n.id !== id)
    }));
  },

  fetchInboxData: async () => {
    const user = useAuthStore.getState().user;
    if (!user) return;

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user.id);
    if (!isUuid || !isSupabaseConfigured) {
      set({ conversations: [], isLoading: false });
      return;
    }

    if (inboxFetchInFlight) return;
    inboxFetchAbort?.abort();
    const controller = new AbortController();
    inboxFetchAbort = controller;
    const myGen = ++inboxFetchGen;
    inboxFetchInFlight = true;
    set({ isLoading: true });
    
    try {
      const apiRes = await crmFetch<{ conversations?: any[] }>('/api/conversations?limit=50', {
        signal: controller.signal,
      });
      if (myGen !== inboxFetchGen || controller.signal.aborted) return;
      if (!apiRes.ok || !Array.isArray(apiRes.data?.conversations)) {
        throw new Error(apiRes.error || 'Could not load workspace conversations');
      }
      const data = apiRes.data.conversations;

      if (data && data.length > 0) {
        const mappedConvos: ConversationThread[] = data.map((dbConv: any) => {
          const sortedMsgs = (dbConv.messages || []).sort(
            (a: any, b: any) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
          );
          const lastMsg = sortedMsgs[sortedMsgs.length - 1];

          return {
            id: dbConv.id,
            db_id: dbConv.id,
            lead_id: dbConv.lead_id,
            organization_id: dbConv.organization_id || null,
            lead: dbConv.leads,
            customerName: dbConv.leads?.name || dbConv.customer_name || 'Unknown',
            channel: dbConv.channel as any,
            status: dbConv.status,
            control_mode: dbConv.control_mode === 'human' ? 'human' : 'ai',
            unread: dbConv.unread_count > 0,
            assigned_to: dbConv.assigned_to || null,
            priority: (dbConv.metadata?.priority || 'medium') as any,
            lastMessage: lastMsg?.content || dbConv.last_message || 'No messages yet',
            lastMessageAt: lastMsg ? formatTime(lastMsg.created_at) : '',
            messages: sortedMsgs.map((m: any) => ({
              id: m.id,
              db_id: m.id,
              sender: m.role,
              text: m.content,
              timestamp: formatTime(m.created_at),
              direction: m.direction,
              status: m.status || 'sent',
              external_message_id: m.external_message_id || null,
              reply_to_external_id: m.reply_to_external_id || null,
              error_code: m.error_code || null,
              error_message: m.error_message || null,
              attachments: Array.isArray(m.attachments) ? m.attachments : [],
              is_internal: m.is_internal || false,
            }))
          };
        });

        if (myGen === inboxFetchGen) {
          set({ conversations: mappedConvos });
        }
      } else if (myGen === inboxFetchGen) {
        set({ conversations: [] });
      }
    } catch (err) {
      if (myGen === inboxFetchGen && !controller.signal.aborted) {
        console.error("Error fetching inbox data:", err);
        set({ conversations: [] });
      }
    } finally {
      if (myGen === inboxFetchGen) {
        inboxFetchInFlight = false;
        set({ isLoading: false });
      }
    }
  },

  subscribeToInbox: (organizationId?: string | null) => {
    if (get().subscriptionActive) return;
    const user = useAuthStore.getState().user;
    if (!user) return;

    const scheduleRefresh = () => {
      if (inboxDebounceTimer) return;
      inboxDebounceTimer = setTimeout(() => {
        inboxDebounceTimer = null;
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          void get().fetchInboxData();
        }
      }, 350);
    };

    const startPolling = (delayMs: number) => {
      if (typeof window === 'undefined') return;
      if (inboxPollingInterval) clearInterval(inboxPollingInterval);
      inboxPollingInterval = setInterval(() => {
        if (document.visibilityState === 'visible' && get().activeSection === 'conversations') {
          void get().fetchInboxData();
        }
      }, delayMs);
    };

    // Adaptive fallback polling: 10s when Realtime is offline/unpublished; 30s when SUBSCRIBED.
    startPolling(10000);

    if (typeof document !== 'undefined' && !inboxVisibilityListener) {
      inboxVisibilityListener = () => {
        if (document.visibilityState === 'visible' && get().activeSection === 'conversations') {
          void get().fetchInboxData();
        }
      };
      document.addEventListener('visibilitychange', inboxVisibilityListener);
    }

    // Strictly tenant-scoped Realtime subscription guarded by monotonic generation + active user check
    const currentGen = ++inboxSubscriptionGen;
    const attachTenantChannel = (orgId: string | null) => {
      if (!orgId || !UUID_RE.test(orgId)) return;
      if (currentGen !== inboxSubscriptionGen) return;
      if (!get().subscriptionActive || useAuthStore.getState().user?.id !== user.id) return;
      if (inboxSubscribedOrgId === orgId && realtimeSubscription) return;
      if (realtimeSubscription) {
        supabase.removeChannel(realtimeSubscription);
        realtimeSubscription = null;
      }
      inboxSubscribedOrgId = orgId;
      realtimeSubscription = supabase
        .channel(`inbox_changes:${orgId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'conversations',
            filter: `organization_id=eq.${orgId}`,
          },
          () => {
            scheduleRefresh();
          }
        )
        .subscribe((status) => {
          if (currentGen !== inboxSubscriptionGen) return;
          const connected = status === 'SUBSCRIBED';
          if (connected !== inboxRealtimeSubscribed) {
            inboxRealtimeSubscribed = connected;
            startPolling(connected ? 30000 : 10000);
          }
        });
    };

    set({ subscriptionActive: true });

    if (isSupabaseConfigured && typeof window !== 'undefined') {
      if (organizationId && UUID_RE.test(organizationId)) {
        attachTenantChannel(organizationId);
      } else {
        void resolveClientOrganizationId(user.id)
          .then((orgId) => attachTenantChannel(orgId))
          .catch(() => {
            // Keep safe visibility-guarded polling active without opening unfiltered channels
          });
      }
    }
  },

  unsubscribeFromInbox: () => {
    inboxSubscriptionGen += 1;
    if (realtimeSubscription) {
      supabase.removeChannel(realtimeSubscription);
      realtimeSubscription = null;
    }
    if (inboxPollingInterval) {
      clearInterval(inboxPollingInterval);
      inboxPollingInterval = null;
    }
    if (inboxDebounceTimer) {
      clearTimeout(inboxDebounceTimer);
      inboxDebounceTimer = null;
    }
    if (typeof document !== 'undefined' && inboxVisibilityListener) {
      document.removeEventListener('visibilitychange', inboxVisibilityListener);
      inboxVisibilityListener = null;
    }
    inboxRealtimeSubscribed = false;
    inboxSubscribedOrgId = null;
    set({ subscriptionActive: false });
  },

  resetDashboardStore: () => {
    inboxFetchAbort?.abort();
    inboxFetchAbort = null;
    inboxFetchGen += 1;
    inboxFetchInFlight = false;
    get().unsubscribeFromInbox();
    set({
      activeSection: 'overview',
      conversations: [],
      selectedConversationId: null,
      activityFeed: [],
      smartNudges: INITIAL_NUDGES,
      isSidebarCollapsed: false,
      isLoading: false,
      subscriptionActive: false,
      isInternalMode: false,
      collisionWarning: null
    });
  }
}));

if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  (window as any).__starx_dashboard_store = useDashboardStore;
}
