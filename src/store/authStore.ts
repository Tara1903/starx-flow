import { create } from 'zustand';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { syncAccessTokenCookie, clearAccessTokenCookie } from '../lib/auth/clientCookie';
import { useAgentStore } from './agentStore';
import { useVoiceStore } from './voiceStore';
import { useBusinessStore } from './businessStore';

/* ──────────────────────────────────────────────
   TYPES
   ────────────────────────────────────────────── */

export interface Workflow {
  editVersion?: number;
  id: string;
  name: string;
  description: string;
  trigger: string;
  action: string;
  isActive: boolean;
  channel: 'WhatsApp' | 'SMS' | 'Reviews' | 'Instagram' | 'Web';
  aiTone: 'Friendly' | 'Professional' | 'Casual' | 'Urgent';
  customPrompt: string;
  executionsCount: number;
  successRate: number;
  savedHours: number;
  config?: any;
}

export interface Agent {
  id: string;
  name: string;
  role: 'receptionist' | 'booking' | 'review' | 'sales' | string;
  description: string;
  isActive: boolean;
  systemPrompt: string;
  permissions: string[];
  knowledgeCategories?: string[];
  allowedHandoffRoles?: string[];
  maxExecutionSteps?: number;
  requireHumanApproval?: boolean;
  fleetStatus?: 'enabled' | 'paused' | 'disabled';
  schedule?: { time: string; timeZone: string; message: string } | null;
  stopped?: boolean;
  effectiveFleetTools?: string[];
}

export interface AgentMemory {
  id: string;
  leadId: string | null;
  key: string;
  value: string;
  createdAt: string;
}

export interface Call {
  id: string;
  leadId: string | null;
  customerName: string;
  customerPhone: string;
  direction: 'inbound' | 'outbound';
  status: 'completed' | 'missed' | 'ongoing' | 'failed';
  durationSeconds: number;
  recordingUrl: string;
  transcription: { role: 'agent' | 'customer' | string; text: string; timestamp: string }[];
  summary: string;
  sentiment: 'positive' | 'neutral' | 'negative' | string;
  callMemory: { key: string; value: string }[];
  createdAt: string;
}

export interface BusinessMemory {
  id: string;
  key: string;
  value: string;
  category: 'general' | 'faq' | 'policy' | 'hours' | string;
}

export interface BusinessGoal {
  id: string;
  title: string;
  description: string;
  targetValue: number;
  currentValue: number;
  unit: 'bookings' | 'hours' | 'percent' | 'usd' | 'count' | string;
  targetDate: string | null;
  status: 'active' | 'achieved' | 'failed' | string;
}

export interface ConnectedChannel {
  id: string;
  channelKey: string;
  isConnected: boolean;
  credentials: Record<string, string>;
  lastSynced: string | null;
}

export interface SimulationLog {
  id: string;
  timestamp: string;
  type: 'trigger' | 'ai_process' | 'ai_reply' | 'success' | 'system';
  channel: string;
  message: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  businessName: string;
  businessType: string;
  role: string;
  onboardingComplete: boolean;
  plan?: string;
}

interface AuthState {
  isLoggedIn: boolean;
  isLoading: boolean;
  oauthError: string | null;
  user: UserProfile | null;
  workflows: Workflow[];
  connectedChannels: ConnectedChannel[];
  logs: SimulationLog[];
  chartData: { day: string; value: number }[];
  selectedWorkflowId: string | null;


  // Auth (8-Character OTP & Password)
  sendOtp: (
    email: string,
    metadata?: {
      business_name?: string;
      owner_name?: string;
      business_type?: string;
      phone?: string;
      shield_score?: number;
    },
    purpose?: 'signup' | 'login'
  ) => Promise<{ error: string | null; expiresAt?: string }>;
  verifyOtp: (
    email: string,
    code: string
  ) => Promise<{ error: string | null; user?: UserProfile; isNewUser?: boolean }>;
  sendMagicLink: (email: string, metadata?: {
    business_name?: string;
    owner_name?: string;
    business_type?: string;
    shield_score?: number;
  }, redirectTo?: string) => Promise<{ error: string | null }>;
  signInWithGoogle: (redirectTo?: string) => Promise<{ error: string | null }>;
  signInWithPassword: (email: string, password: string) => Promise<{ error: string | null }>;
  signUpWithPassword: (
    email: string,
    password: string,
    metadata?: {
      business_name?: string;
      owner_name?: string;
      business_type?: string;
      phone?: string;
    },
    emailRedirectTo?: string
  ) => Promise<{ error: string | null; user?: UserProfile; isNewUser?: boolean; confirmationRequired?: boolean }>;
  logout: () => Promise<void>;
  initSession: () => Promise<void>;
  clearOAuthError: () => void;
  requestPasswordReset: (email: string, redirectTo?: string) => Promise<{ error: string | null }>;
  completePasswordReset: (newPassword: string) => Promise<{ error: string | null }>;

  // Workflows
  fetchWorkflows: () => Promise<void>;
  toggleWorkflow: (id: string) => Promise<void>;
  updateWorkflowPrompt: (id: string, prompt: string, tone: Workflow['aiTone']) => Promise<void>;
  addWorkflow: (workflow: Omit<Workflow, 'id' | 'executionsCount' | 'successRate' | 'savedHours'>) => Promise<void>;
  updateWorkflow: (id: string, updates: Partial<Workflow>, expectedVersion?: number) => Promise<void>;

  // Channels
  fetchChannels: () => Promise<void>;
  updateChannelConnection: (channelKey: string, isConnected: boolean, credentials?: Record<string, string>) => Promise<{ error: string | null }>;

  // Logs
  fetchLogs: () => Promise<void>;
  fetchChartData: () => Promise<void>;
  addLog: (type: SimulationLog['type'], channel: string, message: string) => void;
  clearLogs: () => void;



}

/* ──────────────────────────────────────────────
   DB → TS CONVERTERS
   ────────────────────────────────────────────── */

function dbRowToWorkflow(row: Record<string, unknown>): Workflow {
  return {
    id: row.id as string,
    name: row.name as string,
    description: (row.description as string) || '',
    trigger: row.trigger as string,
    action: row.action as string,
    isActive: row.is_active as boolean,
    channel: row.channel as Workflow['channel'],
    aiTone: row.ai_tone as Workflow['aiTone'],
    customPrompt: (row.custom_prompt as string) || '',
    executionsCount: (row.executions_count as number) || 0,
    successRate: Number(row.success_rate) || 100,
    savedHours: Number(row.saved_hours) || 0,
    config: row.config || {},
    editVersion: Number(row.edit_version ?? 0),
  };
}

function dbRowToChannel(row: Record<string, unknown>): ConnectedChannel {
  return {
    id: row.id as string,
    channelKey: row.channel_key as string,
    isConnected: row.is_connected as boolean,
    credentials: (row.credentials as Record<string, string>) || {},
    lastSynced: row.last_synced as string | null,
  };
}

function dbRowToAgent(row: Record<string, unknown>): Agent {
  return {
    id: row.id as string,
    name: row.name as string,
    role: row.role as Agent['role'],
    description: (row.description as string) || '',
    isActive: row.is_active as boolean,
    systemPrompt: row.system_prompt as string,
    permissions: (row.permissions as string[]) || [],
  };
}

function dbRowToMemory(row: Record<string, unknown>): AgentMemory {
  return {
    id: row.id as string,
    leadId: (row.lead_id as string) || null,
    key: row.key as string,
    value: row.value as string,
    createdAt: row.created_at as string,
  };
}

function dbRowToCall(row: Record<string, unknown>): Call {
  return {
    id: row.id as string,
    leadId: (row.lead_id as string) || null,
    customerName: (row.customer_name as string) || '',
    customerPhone: (row.customer_phone as string) || '',
    direction: (row.direction as Call['direction']) || 'inbound',
    status: (row.status as Call['status']) || 'completed',
    durationSeconds: (row.duration_seconds as number) || 0,
    recordingUrl: (row.recording_url as string) || '',
    transcription: (row.transcription as Call['transcription']) || [],
    summary: (row.summary as string) || '',
    sentiment: (row.sentiment as Call['sentiment']) || 'neutral',
    callMemory: (row.call_memory as Call['callMemory']) || [],
    createdAt: row.created_at as string,
  };
}

function dbRowToBusinessMemory(row: Record<string, unknown>): BusinessMemory {
  return {
    id: row.id as string,
    key: row.key as string,
    value: row.value as string,
    category: (row.category as string) || 'general',
  };
}

function dbRowToBusinessGoal(row: Record<string, unknown>): BusinessGoal {
  return {
    id: row.id as string,
    title: row.title as string,
    description: (row.description as string) || '',
    targetValue: Number(row.target_value) || 0,
    currentValue: Number(row.current_value) || 0,
    unit: (row.unit as string) || 'count',
    targetDate: row.target_date as string | null,
    status: (row.status as string) || 'active',
  };
}


/* ──────────────────────────────────────────────
   STORE
   ────────────────────────────────────────────── */

const DEFAULT_CHANNELS: ConnectedChannel[] = [
  { id: 'chan-1', channelKey: 'whatsapp', isConnected: false, credentials: {}, lastSynced: null },
  { id: 'chan-2', channelKey: 'instagram', isConnected: false, credentials: {}, lastSynced: null },
  { id: 'chan-3', channelKey: 'google_calendar', isConnected: false, credentials: {}, lastSynced: null },
  { id: 'chan-4', channelKey: 'stripe', isConnected: false, credentials: {}, lastSynced: null },
  { id: 'chan-5', channelKey: 'sms', isConnected: false, credentials: {}, lastSynced: null },
  { id: 'chan-6', channelKey: 'resend', isConnected: false, credentials: {}, lastSynced: null }
];

const DEFAULT_WORKFLOWS: Workflow[] = [
  {
    id: 'wf-1',
    name: 'Instant WhatsApp Inbound Qualification & Booking',
    description: 'Autonomous reception agent captures client requirements, checks live Google Calendar availability, and reserves appointments in under 2 seconds.',
    trigger: 'Incoming WhatsApp Message',
    action: 'Check Calendar & Book Slot',
    isActive: true,
    channel: 'WhatsApp',
    aiTone: 'Professional',
    customPrompt: 'You are the AI receptionist for our business. Be warm, professional, verify client requirements, check calendar availability, and confirm bookings.',
    executionsCount: 0,
    successRate: 100,
    savedHours: 0
  },
  {
    id: 'wf-2',
    name: 'Instagram DM Lead Conversion & Triage',
    description: 'Detects high-intent comments and DMs, provides pricing info, and proposes booking slots directly in Instagram.',
    trigger: 'Instagram Direct Message',
    action: 'Qualify & Schedule',
    isActive: true,
    channel: 'Instagram',
    aiTone: 'Friendly',
    customPrompt: 'Answer questions about our services and pricing, and guide the prospect to schedule an initial consultation.',
    executionsCount: 0,
    successRate: 100,
    savedHours: 0
  },
  {
    id: 'wf-3',
    name: 'Automated 24h & 1h Appointment Reminders',
    description: 'Dispatches WhatsApp reminders to slash costly no-shows by up to 70% with two-way cancellation/rescheduling support.',
    trigger: '24 Hours Before Appointment',
    action: 'Send WhatsApp Reminder',
    isActive: true,
    channel: 'WhatsApp',
    aiTone: 'Friendly',
    customPrompt: 'Send appointment reminder with time, location, staff member name, and cancel/reschedule option.',
    executionsCount: 0,
    successRate: 100,
    savedHours: 0
  },
  {
    id: 'wf-4',
    name: 'Automated 5-Star Google Review Booster',
    description: 'Triggers a personalized WhatsApp review request 2 hours after completed appointment to build local search dominance.',
    trigger: '2 Hours Post-Appointment',
    action: 'Request Google Review',
    isActive: true,
    channel: 'Reviews',
    aiTone: 'Friendly',
    customPrompt: 'Thank the client for visiting and ask if they would take 30 seconds to share their experience on Google.',
    executionsCount: 0,
    successRate: 100,
    savedHours: 0
  }
];

let isInitSessionRunning = false;
let pendingInitSession = false;
let sessionGeneration = 0;

function readOAuthParamsFromWindow(): { hasCallbackToken: boolean; oauthError: string | null } {
  if (typeof window === 'undefined') {
    return { hasCallbackToken: false, oauthError: null };
  }
  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const rawErr =
    hash.get('error_description') ||
    search.get('error_description') ||
    search.get('oauth_error') ||
    hash.get('error') ||
    search.get('error');
  const hasCallbackToken = Boolean(
    hash.get('access_token') ||
    hash.get('refresh_token') ||
    search.get('code')
  );
  return {
    hasCallbackToken,
    oauthError: rawErr ? rawErr.replace(/\+/g, ' ').trim() : null,
  };
}

async function applyAuthenticatedSession(session: { user?: any } | null, generation: number): Promise<boolean> {
  if (!session?.user) return false;
  syncAccessTokenCookie().catch(() => {});

  let profile: any = null;
  for (let i = 0; i < 3; i++) {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .single();

    if (data) {
      profile = data;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }

  if (generation !== sessionGeneration) return false;

  if (profile) {
    const onboardingComplete = !!profile.onboarding_complete;
    useAuthStore.setState({
      isLoggedIn: true,
      isLoading: false,
      oauthError: null,
      user: {
        id: profile.id,
        name: profile.owner_name,
        email: profile.email || session.user.email || '',
        businessName: profile.business_name,
        businessType: profile.business_type,
        role: profile.role,
        onboardingComplete,
      },
    });

    const state = useAuthStore.getState();
    state.fetchWorkflows().catch(console.error);
    state.fetchChannels().catch(console.error);
    state.fetchLogs().catch(console.error);
    state.fetchChartData().catch(console.error);
    useAgentStore.getState().fetchAgents().catch(console.error);
    useAgentStore.getState().fetchMemories().catch(console.error);
    useVoiceStore.getState().fetchCalls().catch(console.error);
    useBusinessStore.getState().fetchBusinessMemories().catch(console.error);
    useBusinessStore.getState().fetchBusinessGoals().catch(console.error);
    return true;
  }

  const metaName =
    session.user.user_metadata?.full_name ||
    session.user.user_metadata?.name ||
    session.user.user_metadata?.owner_name ||
    'User';
  useAuthStore.setState({
    isLoggedIn: true,
    isLoading: false,
    oauthError: null,
    user: {
      id: session.user.id,
      name: String(metaName),
      email: session.user.email || '',
      businessName: 'My Business',
      businessType: 'Other',
      role: 'owner',
      onboardingComplete: false,
    },
  });
  return true;
}
function clearSignedOutSession() {
  sessionGeneration++;
  // Clear potentially cached onboarding state to avoid cross-account contamination
  try {
    clearAccessTokenCookie();
    localStorage.removeItem('starx_onboarding_state');
    localStorage.removeItem('starx_auth_user_v1');
    localStorage.removeItem('starx_admin_auth_v1');
  } catch (e) {
    // ignore
  }
  // Clear modular store states
  useAgentStore.getState().resetAgentStore();
  useVoiceStore.getState().resetVoiceStore();
  useBusinessStore.getState().resetBusinessStore();
  import('./onboardingStore').then(({ useOnboardingStore }) => {
    useOnboardingStore.getState().reset();
  }).catch(() => {});

  useAuthStore.setState({
    isLoading: false,
    isLoggedIn: false,
    user: null,
    workflows: [],
    connectedChannels: [],
    logs: [],
    selectedWorkflowId: null,
  });
  import('./adminStore').then(({ useAdminStore }) => useAdminStore.getState().logoutAdmin());
  import('./dashboardStore').then(({ useDashboardStore }) => useDashboardStore.getState().resetDashboardStore());
}


export const useAuthStore = create<AuthState>((set, get) => ({
  isLoggedIn: false,
  isLoading: true,
  oauthError: null,
  user: null,
  clearOAuthError: () => set({ oauthError: null }),
  workflows: DEFAULT_WORKFLOWS,
  connectedChannels: DEFAULT_CHANNELS,
  chartData: [
    { day: "Mon", value: 0 },
    { day: "Tue", value: 0 },
    { day: "Wed", value: 0 },
    { day: "Thu", value: 0 },
    { day: "Fri", value: 0 },
    { day: "Sat", value: 0 },
    { day: "Sun", value: 0 },
  ],
  logs: [],
  selectedWorkflowId: null,


  /* ─── INIT SESSION (call on app mount) ─── */
  initSession: async () => {
    const initialUrl = readOAuthParamsFromWindow();
    if (initialUrl.oauthError) {
      set({ oauthError: initialUrl.oauthError });
    }

    // Check if cached or test user profile is stored locally
    try {
      if (typeof window !== 'undefined') {
        const stored = localStorage.getItem('starx_auth_user_v1');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && parsed.email) {
            set({ isLoggedIn: true, isLoading: false, user: parsed });
            return;
          }
        }
      }
    } catch {
      // ignore
    }

    if (!isSupabaseConfigured) {
      set({ isLoading: false });
      return;
    }

    if (isInitSessionRunning) {
      pendingInitSession = true;
      return;
    }
    isInitSessionRunning = true;
    const generation = sessionGeneration;

    try {
      const urlAfter = readOAuthParamsFromWindow();
      const timeoutMs = initialUrl.hasCallbackToken || urlAfter.hasCallbackToken ? 15000 : 12000;
      const result = await Promise.race([
        supabase.auth.getSession(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), timeoutMs)),
      ]) as { data?: { session?: { user?: any } | null } };
      let session = result?.data?.session ?? null;

      // In PKCE or hash callback flows, give Supabase client one extra tick if URL code/token was detected
      if (!session?.user && (initialUrl.hasCallbackToken || urlAfter.hasCallbackToken)) {
        const code = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('code') : null;
        if (code) {
          const exchanged = await supabase.auth.exchangeCodeForSession(code).catch(() => null);
          session = exchanged?.data?.session ?? null;
        }
        if (!session?.user) {
          await new Promise((resolve) => setTimeout(resolve, 350));
          const retry = await supabase.auth.getSession().catch(() => null);
          session = retry?.data?.session ?? null;
        }
      }

      if (await applyAuthenticatedSession(session, generation)) {
        return;
      }
    } catch (e) {
      console.error('[StarX Auth] Session init error:', e);
    } finally {
      isInitSessionRunning = false;
      if (pendingInitSession) {
        pendingInitSession = false;
        void get().initSession();
      }
    }

    // Only set logged out if we don't already have a session active and aren't waiting for queued re-init
    if (!pendingInitSession && !get().user) {
      set({ isLoggedIn: false, isLoading: false });
    } else if (!pendingInitSession) {
      set({ isLoading: false });
    }
  },

  /* ─── 8-CHARACTER OTP AUTHENTICATION ─── */
  sendOtp: async (email, metadata, purpose = 'login') => {
    try {
      const res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, metadata, purpose }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return { error: data.error || 'Failed to send verification code. Please try again.' };
      }
      return { error: null, expiresAt: data.expiresAt };
    } catch {
      return { error: 'Network error. Please try again.' };
    }
  },

  verifyOtp: async (email, code) => {
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return { error: data.error || 'Verification failed. Please check the code.' };
      }

      // If tokenHash was returned and Supabase client is active, sync Supabase auth session
      if (data.tokenHash && isSupabaseConfigured) {
        try {
          await supabase.auth.verifyOtp({
            token_hash: data.tokenHash,
            type: 'email',
          });
          await syncAccessTokenCookie();
        } catch (syncErr) {
          console.warn('[StarX Auth] Supabase client session sync notice:', syncErr);
        }
      }

      if (data.user) {
        set({
          isLoggedIn: true,
          user: data.user,
        });

        // Trigger background data sync
        get().fetchWorkflows().catch(console.error);
        get().fetchChannels().catch(console.error);
        get().fetchLogs().catch(console.error);
        get().fetchChartData().catch(console.error);
        useAgentStore.getState().fetchAgents().catch(console.error);
        useAgentStore.getState().fetchMemories().catch(console.error);
        useVoiceStore.getState().fetchCalls().catch(console.error);
        useBusinessStore.getState().fetchBusinessMemories().catch(console.error);
        useBusinessStore.getState().fetchBusinessGoals().catch(console.error);
      }

      return { error: null, user: data.user, isNewUser: data.isNewUser };
    } catch {
      return { error: 'Network error. Please try again.' };
    }
  },

  /* ─── LEGACY MAGIC LINK ALIAS (ROUTED TO 8-CHAR OTP) ─── */
  sendMagicLink: async (email, metadata) => {
    return get().sendOtp(email, metadata, 'login');
  },

  /* ─── GOOGLE LOGIN ─── */
  signInWithGoogle: async (redirectTo) => {
    if (!isSupabaseConfigured) {
      return { error: 'Supabase is not configured.' };
    }

    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectTo || `${window.location.origin}/dashboard`,
        },
      });

      if (error) {
        return { error: error.message };
      }

      return { error: null };
    } catch (e) {
      return { error: 'Network error. Please try again.' };
    }
  },

  /* ─── SIGN IN WITH PASSWORD ─── */
  signInWithPassword: async (email, password) => {
    if (!isSupabaseConfigured) {
      return { error: 'Supabase is not configured.' };
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        return { error: error.message };
      }

      if (data?.user) {
        syncAccessTokenCookie().catch(() => {});
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single();

        if (profile) {
          const onboardingComplete = !!profile.onboarding_complete;

          set({
            isLoggedIn: true,
            user: {
              id: profile.id,
              name: profile.owner_name,
              email: profile.email || data.user.email || '',
              businessName: profile.business_name,
              businessType: profile.business_type,
              role: profile.role,
              onboardingComplete,
            },
          });
        } else {
          set({
            isLoggedIn: true,
            user: {
              id: data.user.id,
              name: 'User',
              email: data.user.email || '',
              businessName: 'My Business',
              businessType: 'Other',
              role: 'user',
              onboardingComplete: false,
            },
          });
        }

        // Fetch background data without blocking UI
        get().fetchWorkflows().catch(console.error);
        get().fetchChannels().catch(console.error);
        get().fetchLogs().catch(console.error);
        get().fetchChartData().catch(console.error);
      }

      return { error: null };
    } catch (e) {
      return { error: 'Network error. Please try again.' };
    }
  },

  /* ─── SIGN UP WITH PASSWORD ─── */
  signUpWithPassword: async (email, password, metadata, emailRedirectTo) => {
    if (!isSupabaseConfigured) {
      return { error: 'Supabase is not configured.' };
    }

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          ...(emailRedirectTo ? { emailRedirectTo } : {}),
          data: {
            owner_name: metadata?.owner_name || '',
            business_name: metadata?.business_name || '',
            business_type: metadata?.business_type || '',
            phone: metadata?.phone || '',
          },
        },
      });

      if (error) {
        return { error: error.message };
      }

      if (data?.user && data.session) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single();

        if (profile) {
          set({
            isLoggedIn: true,
            user: {
              id: profile.id,
              name: profile.owner_name || metadata?.owner_name || 'User',
              email: profile.email || data.user.email || '',
              businessName: profile.business_name || metadata?.business_name || 'My Business',
              businessType: profile.business_type || metadata?.business_type || 'Other',
              role: profile.role || 'user',
              onboardingComplete: !!profile.onboarding_complete,
            },
          });
        }
        return { error: null, user: get().user || undefined, isNewUser: true };
      }

      return { error: null, confirmationRequired: Boolean(data?.user && !data.session) };
    } catch (e: any) {
      return { error: e?.message || 'Network error. Please try again.' };
    }
  },

  /* ─── LOGOUT ─── */
  logout: async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    if (get().isLoggedIn || get().user) clearSignedOutSession();
  },

  /* ─── PASSWORD RECOVERY ─── */
  requestPasswordReset: async (email, redirectTo) => {
    if (!isSupabaseConfigured) {
      return { error: 'Authentication service is not configured.' };
    }
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { error: 'Please enter a valid email address.' };
    }
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://starx-flow.runs-on.dev';
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: redirectTo || `${origin}/auth/reset-password`,
      });
      if (error) return { error: error.message };
      return { error: null };
    } catch (e: any) {
      return { error: e?.message || 'Could not send password recovery email.' };
    }
  },

  completePasswordReset: async (newPassword) => {
    if (!isSupabaseConfigured) {
      return { error: 'Authentication service is not configured.' };
    }
    if (!newPassword || newPassword.length < 8) {
      return { error: 'Password must be at least 8 characters.' };
    }
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) return { error: error.message };
      return { error: null };
    } catch (e: any) {
      return { error: e?.message || 'Could not update password.' };
    }
  },

  /* ─── FETCH WORKFLOWS ─── */
  fetchWorkflows: async () => {
    const user = get().user;
    if (!user || !isSupabaseConfigured) return;

    try {
      const { data, error } = await supabase
        .from('workflows')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true });

      if (error) {
        console.error('[StarX] Fetch workflows error:', error);
        return;
      }

      if (data) {
        if (get().user?.id !== user.id) return;
        const workflows = data.map(dbRowToWorkflow);
        const currentSelectedId = get().selectedWorkflowId;
        const preservedSelectedId =
          currentSelectedId && workflows.some((w) => w.id === currentSelectedId)
            ? currentSelectedId
            : workflows.length > 0
              ? workflows[0].id
              : null;
        set({
          workflows,
          selectedWorkflowId: preservedSelectedId,
          logs: [
            {
              id: `log-loaded-${Date.now()}`,
              timestamp: new Date().toLocaleTimeString(),
              type: 'system',
              channel: 'System',
              message: `Loaded ${workflows.length} workflow nodes. ${workflows.filter(w => w.isActive).length} active.`,
            },
          ],
        });
      }
    } catch (e) {
      console.error('[StarX] Fetch workflows exception:', e);
    }
  },

  /* ─── FETCH CHANNELS ─── */
  fetchChannels: async () => {
    const user = get().user;
    if (!user || !isSupabaseConfigured) return;

    try {
      const { data, error } = await supabase
        .from('connected_channels')
        .select('*')
        .eq('user_id', user.id);

      if (error) {
        console.error('[StarX] Fetch channels error:', error);
        return;
      }

      if (data) {
        set({ connectedChannels: data.map(dbRowToChannel) });
      }
    } catch (e) {
      console.error('[StarX] Fetch channels exception:', e);
    }
  },

  /* ─── UPDATE CHANNEL CONNECTION ─── */
  updateChannelConnection: async (channelKey, isConnected, credentials) => {
    const user = get().user;
    if (!user || !isSupabaseConfigured) return { error: 'Not authenticated' };

    try {
      const updateData: any = { 
        is_connected: isConnected,
        last_synced: new Date().toISOString()
      };
      
      if (credentials) {
        updateData.credentials = credentials;
      }

      // Upsert the channel record (Supabase UNIQUE constraint on user_id + channel_key handles the conflict)
      const { data, error } = await supabase
        .from('connected_channels')
        .upsert(
          {
            user_id: user.id,
            channel_key: channelKey,
            ...updateData
          },
          { onConflict: 'user_id, channel_key' }
        )
        .select()
        .single();

      if (error) {
        console.error('[StarX] Update channel error:', error);
        return { error: error.message };
      }

      if (data) {
        // Optimistically update local state
        const updatedChannel = dbRowToChannel(data);
        set((state) => {
          const exists = state.connectedChannels.find(c => c.channelKey === channelKey);
          if (exists) {
            return {
              connectedChannels: state.connectedChannels.map(c => 
                c.channelKey === channelKey ? updatedChannel : c
              )
            };
          } else {
            return {
              connectedChannels: [...state.connectedChannels, updatedChannel]
            };
          }
        });
        
        get().addLog('system', channelKey, isConnected ? `Integration connected successfully.` : `Integration disconnected.`);
      }

      return { error: null };
    } catch (e) {
      return { error: 'Network error. Please try again.' };
    }
  },

  /* ─── TOGGLE WORKFLOW ─── */
  toggleWorkflow: async (id) => {
    const workflow = get().workflows.find((w) => w.id === id);
    if (!workflow) return;

    const nextState = !workflow.isActive;

    // Optimistic update
    set((state) => ({
      workflows: state.workflows.map((w) =>
        w.id === id ? { ...w, isActive: nextState } : w
      ),
    }));

    try {
      await get().updateWorkflow(id, { isActive: nextState }, workflow.editVersion);
    } catch (error) {
      set((state) => ({
        workflows: state.workflows.map((w) =>
          w.id === id ? { ...w, isActive: workflow.isActive } : w
        ),
      }));
      console.error('[StarX] Toggle workflow error:', error);
    }
  },

  /* ─── UPDATE WORKFLOW PROMPT ─── */
  updateWorkflowPrompt: async (id, prompt, tone) => {
    const workflow = get().workflows.find((w) => w.id === id);
    if (!workflow) return;

    // Optimistic update
    set((state) => ({
      workflows: state.workflows.map((w) =>
        w.id === id ? { ...w, customPrompt: prompt, aiTone: tone } : w
      ),
    }));

    try {
      await get().updateWorkflow(id, { customPrompt: prompt, aiTone: tone }, workflow.editVersion);
    } catch (error) {
      set((state) => ({
        workflows: state.workflows.map((w) =>
          w.id === id
            ? { ...w, customPrompt: workflow.customPrompt, aiTone: workflow.aiTone }
            : w
        ),
      }));
      console.error('[StarX] Update prompt error:', error);
    }
  },

  /* ─── ADD WORKFLOW ─── */
  addWorkflow: async (newWf) => {
    const user = get().user;
    if (!user) throw new Error('Sign in to save a workflow.');
    const { data, error } = await supabase.from('workflows').insert({
      user_id: user.id,
      name: newWf.name.trim(),
      description: newWf.description,
      trigger: newWf.trigger,
      action: newWf.action,
      is_active: newWf.isActive,
      channel: newWf.channel,
      ai_tone: newWf.aiTone,
      custom_prompt: newWf.customPrompt,
      config: newWf.config || {},
    }).select().single();
    if (error || !data) throw new Error('Could not save this workflow. Please try again.');
    if (get().user?.id !== user.id) return;
    const saved = dbRowToWorkflow(data);
    set((state) => ({ workflows: [...state.workflows.filter(w => w.id !== saved.id), saved] }));
    get().addLog('system', saved.channel, `Deployed new workflow: "${saved.name}"`);
  },

  /* ─── UPDATE WORKFLOW ─── */
  updateWorkflow: async (id, updates, expectedVersion) => {
    const workflow = get().workflows.find((w) => w.id === id);
    const user = get().user;
    if (!user || !workflow) throw new Error('This workflow is unavailable. Reopen the workflow list.');

    // Map TS camelCase properties to DB snake_case columns
    const dbUpdates: Record<string, any> = {};
    if (updates.name !== undefined) dbUpdates.name = updates.name;
    if (updates.description !== undefined) dbUpdates.description = updates.description;
    if (updates.trigger !== undefined) dbUpdates.trigger = updates.trigger;
    if (updates.action !== undefined) dbUpdates.action = updates.action;
    if (updates.isActive !== undefined) dbUpdates.is_active = updates.isActive;
    if (updates.channel !== undefined) dbUpdates.channel = updates.channel;
    if (updates.aiTone !== undefined) dbUpdates.ai_tone = updates.aiTone;
    if (updates.customPrompt !== undefined) dbUpdates.custom_prompt = updates.customPrompt;
    if (updates.config !== undefined) dbUpdates.config = updates.config;

    const { data, error } = await supabase.from('workflows')
      .update(dbUpdates).eq('id', id).eq('user_id', user.id)
      .eq('edit_version', expectedVersion ?? workflow.editVersion ?? 0).select().maybeSingle();
    if (!error && !data) throw new Error('This workflow changed in another tab or was removed. Copy your edits, then reload to review the latest version.');
    if (error || !data) throw new Error('Could not save this workflow. Please try again.');
    if (get().user?.id !== user.id) return;
    const saved = dbRowToWorkflow(data);
    set((state) => ({ workflows: state.workflows.map(w => w.id === id ? saved : w) }));
    get().addLog('system', saved.channel, `Updated workflow configuration: "${saved.name}"`);
  },

  /* ─── FETCH & SUBSCRIBE TO LOGS ─── */
  fetchLogs: async () => {
    const user = get().user;
    if (!user || !isSupabaseConfigured) return;

    try {
      // 1. Fetch recent logs
      const { data, error } = await supabase
        .from('execution_logs')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) {
        console.error('[StarX] Fetch logs error:', error);
      } else if (data) {
        const dbLogs: SimulationLog[] = data.reverse().map(row => ({
          id: row.id,
          timestamp: new Date(row.created_at).toLocaleTimeString(),
          type: row.type as SimulationLog['type'],
          channel: row.channel,
          message: row.message,
        }));
        set({ logs: dbLogs });
      }

      // 2. Subscribe to new logs via Realtime
      supabase.channel('public:execution_logs')
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'execution_logs', filter: `user_id=eq.${user.id}` },
          (payload) => {
            const row = payload.new;
            const newLog: SimulationLog = {
              id: row.id,
              timestamp: new Date(row.created_at).toLocaleTimeString(),
              type: row.type as SimulationLog['type'],
              channel: row.channel,
              message: row.message,
            };
            set((state) => ({
              logs: [...state.logs.slice(-49), newLog], // Keep last 50
            }));
          }
        )
        .subscribe();

    } catch (e) {
      console.error('[StarX] Fetch logs exception:', e);
    }
  },

  /* ─── FETCH CHART DATA ─── */
  fetchChartData: async () => {
    const user = get().user;
    if (!user || !isSupabaseConfigured) return;

    try {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const { data, error } = await supabase
        .from('execution_logs')
        .select('created_at')
        .eq('user_id', user.id)
        .eq('type', 'success')
        .gte('created_at', sevenDaysAgo.toISOString());

      if (error) {
        console.error('[StarX] Fetch chart data error:', error);
        return;
      }

      if (data) {
        // Initialize an array for the last 7 days
        const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const aggregated: { day: string; value: number }[] = [];
        
        for (let i = 6; i >= 0; i--) {
          const d = new Date();
          d.setDate(d.getDate() - i);
          aggregated.push({ day: days[d.getDay()], value: 0 });
        }

        // Count occurrences per day
        data.forEach(log => {
          const logDate = new Date(log.created_at);
          const dayName = days[logDate.getDay()];
          const bin = aggregated.find(a => a.day === dayName);
          if (bin) {
            bin.value += 1;
          }
        });

        set({ chartData: aggregated });
      }
    } catch (e) {
      console.error('[StarX] Fetch chart data exception:', e);
    }
  },

  /* ─── ADD LOG (local + optional DB) ─── */
  addLog: async (type, channel, message) => {
    const user = get().user;
    
    if (isSupabaseConfigured && user) {
      // Just write to DB. The Realtime subscription in fetchLogs will pick it up and update the UI.
      const { error } = await supabase.from('execution_logs').insert({
        user_id: user.id,
        type,
        channel,
        message,
      });
      if (error) console.error('[StarX] Log insert error:', error);
    } else {
      // Fallback if no DB
      const newLog: SimulationLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        timestamp: new Date().toLocaleTimeString(),
        type,
        channel,
        message,
      };

      set((state) => ({
        logs: [...state.logs.slice(-49), newLog],
      }));
    }
  },

  clearLogs: () => set({ logs: [] }),

}));

/* ──────────────────────────────────────────────
   AUTH STATE LISTENER (call once in App)
   ────────────────────────────────────────────── */

export function setupAuthListener() {
  if (!isSupabaseConfigured) return () => {};

  const { data: { subscription } } = supabase.auth.onAuthStateChange(
    (event, session) => {
      if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') && session?.user && useAuthStore.getState().user?.id !== session.user.id) {
        const generation = sessionGeneration;
        setTimeout(() => {
          if (generation === sessionGeneration) {
            void applyAuthenticatedSession(session, generation);
          }
        }, 0);
      } else if (event === 'SIGNED_OUT') {
        clearSignedOutSession();
      }
    }
  );

  return () => subscription.unsubscribe();
}

if (typeof window !== 'undefined') {
  (window as any).__starx_auth_store = useAuthStore;
}
