import { create } from 'zustand';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { syncAccessTokenCookie, clearAccessTokenCookie } from '../lib/auth/clientCookie';
import { formatPasskeyError, isPasskeySupported, type RegisteredPasskey } from '../lib/auth/passkey';
import { useAgentStore } from './agentStore';
import { useVoiceStore } from './voiceStore';
import { useBusinessStore } from './businessStore';
import { crmFetch } from '../lib/crm/crmApi';
import { VOICE_AI_SIMULATION_ENABLED } from '../lib/featureFlags';

let executionLogsChannel: ReturnType<typeof supabase.channel> | null = null;
let executionLogsUserId: string | null = null;
let executionLogsSubGen = 0;
let channelsFetchGen = 0;
let logsFetchGen = 0;
let chartFetchGen = 0;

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
  verifySignupOtp: (
    email: string,
    token: string
  ) => Promise<{ error: string | null; user?: UserProfile; isNewUser?: boolean }>;
  resendSignupOtp: (
    email: string
  ) => Promise<{ error: string | null }>;
  sendMagicLink: (email: string, metadata?: {
    business_name?: string;
    owner_name?: string;
    business_type?: string;
    shield_score?: number;
  }, redirectTo?: string) => Promise<{ error: string | null }>;
  signInWithGoogle: (redirectTo?: string) => Promise<{ error: string | null }>;
  signInWithPasskey: () => Promise<{ error: string | null }>;
  listPasskeys: () => Promise<{ passkeys: RegisteredPasskey[]; error: string | null }>;
  registerPasskey: (friendlyName?: string) => Promise<{ passkey?: RegisteredPasskey; error: string | null }>;
  renamePasskey: (passkeyId: string, friendlyName: string) => Promise<{ error: string | null }>;
  deletePasskey: (passkeyId: string) => Promise<{ error: string | null }>;
  signInWithPassword: (email: string, password: string) => Promise<{ error: string | null; emailNotConfirmed?: boolean }>;
  signUpWithPassword: (
    email: string,
    password: string,
    metadata?: {
      business_name?: string;
      owner_name?: string;
      business_type?: string;
      phone?: string;
    }
  ) => Promise<{ error: string | null; user?: UserProfile; isNewUser?: boolean; otpVerificationRequired?: boolean }>;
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
  unsubscribeLogsChannel: () => void;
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

let lastHydratedUserId: string | null = null;
let hydratingUserId: string | null = null;
let hydratingPromise: Promise<boolean> | null = null;

async function applyAuthenticatedSession(session: { user?: any } | null, generation: number): Promise<boolean> {
  if (!session?.user) return false;
  const targetId = String(session.user.id);
  if (
    lastHydratedUserId === targetId &&
    useAuthStore.getState().isLoggedIn &&
    useAuthStore.getState().user?.id === targetId
  ) {
    return true;
  }
  if (hydratingUserId === targetId && hydratingPromise) {
    return hydratingPromise;
  }

  hydratingUserId = targetId;
  const run = (async (): Promise<boolean> => {
    syncAccessTokenCookie().catch(() => {});

    let profile: any = null;
    for (let i = 0; i < 3; i++) {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', targetId)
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

      lastHydratedUserId = profile.id;
      const state = useAuthStore.getState();
      state.fetchWorkflows().catch(console.error);
      state.fetchChannels().catch(console.error);
      state.fetchLogs().catch(console.error);
      state.fetchChartData().catch(console.error);
      useAgentStore.getState().fetchAgents().catch(console.error);
      useAgentStore.getState().fetchMemories().catch(console.error);
      if (VOICE_AI_SIMULATION_ENABLED) {
        useVoiceStore.getState().fetchCalls().catch(console.error);
      }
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
        id: targetId,
        name: String(metaName),
        email: session.user.email || '',
        businessName: 'My Business',
        businessType: 'Other',
        role: 'owner',
        onboardingComplete: false,
      },
    });
    return true;
  })();

  hydratingPromise = run;
  try {
    return await run;
  } finally {
    if (hydratingPromise === run) {
      hydratingPromise = null;
      hydratingUserId = null;
    }
  }
}
function clearSignedOutSession() {
  sessionGeneration++;
  executionLogsSubGen++;
  channelsFetchGen++;
  logsFetchGen++;
  chartFetchGen++;
  lastHydratedUserId = null;
  hydratingUserId = null;
  hydratingPromise = null;
  if (executionLogsChannel) {
    try {
      void supabase.removeChannel(executionLogsChannel);
    } catch {
      // ignore teardown errors
    }
    executionLogsChannel = null;
    executionLogsUserId = null;
  }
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
        if (VOICE_AI_SIMULATION_ENABLED) {
          useVoiceStore.getState().fetchCalls().catch(console.error);
        }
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

  /* ─── PASSKEY SIGN IN & MANAGEMENT (SUPABASE NATIVE WEBAUTHN) ─── */
  signInWithPasskey: async () => {
    if (!isSupabaseConfigured) {
      return { error: 'Supabase is not configured.' };
    }
    if (!isPasskeySupported()) {
      return {
        error: 'Passkeys are not supported in this browser or context. Use password, email code, or Google sign-in.',
      };
    }

    try {
      const { data, error } = await supabase.auth.signInWithPasskey();
      if (error) {
        return { error: formatPasskeyError(error, 'signin') };
      }

      const session = data?.session;
      if (!session?.user) {
        return { error: 'Passkey sign-in did not establish an active session. Please try again.' };
      }

      await syncAccessTokenCookie().catch(() => {});
      sessionGeneration++;
      await applyAuthenticatedSession(session, sessionGeneration);
      return { error: null };
    } catch (e) {
      return { error: formatPasskeyError(e, 'signin') };
    }
  },

  listPasskeys: async () => {
    if (!isSupabaseConfigured) {
      return { passkeys: [], error: 'Supabase is not configured.' };
    }
    try {
      const { data, error } = await supabase.auth.passkey.list();
      if (error) {
        return { passkeys: [], error: formatPasskeyError(error, 'manage') };
      }
      const list = Array.isArray(data) ? data : (data as { passkeys?: any[] } | null)?.passkeys || [];
      const passkeys: RegisteredPasskey[] = list.map((item: any) => ({
        id: String(item.id),
        friendlyName: String(item.friendly_name || item.friendlyName || 'Passkey'),
        createdAt: String(item.created_at || item.createdAt || new Date().toISOString()),
        lastUsedAt: item.last_used_at || item.lastUsedAt || null,
      }));
      return { passkeys, error: null };
    } catch (e) {
      return { passkeys: [], error: formatPasskeyError(e, 'manage') };
    }
  },

  registerPasskey: async (friendlyName) => {
    if (!isSupabaseConfigured) {
      return { error: 'Supabase is not configured.' };
    }
    if (!isPasskeySupported()) {
      return {
        error: 'Passkeys are not supported in this browser or context. Use a supported HTTPS browser with Windows Hello, Touch ID, Face ID, or PIN.',
      };
    }

    try {
      const { data, error } = await supabase.auth.registerPasskey();
      if (error) {
        return { error: formatPasskeyError(error, 'register') };
      }
      if (!data?.id) {
        return { error: 'Passkey registration completed without returning credential details.' };
      }

      let resolvedName = String(data.friendly_name || 'Passkey');
      const trimmedName = friendlyName?.trim();
      if (trimmedName) {
        const updateRes = await supabase.auth.passkey
          .update({ passkeyId: data.id, friendlyName: trimmedName.slice(0, 120) })
          .catch(() => null);
        if (updateRes && !updateRes.error) {
          resolvedName = trimmedName.slice(0, 120);
        }
      }

      return {
        passkey: {
          id: String(data.id),
          friendlyName: resolvedName,
          createdAt: String(data.created_at || new Date().toISOString()),
        },
        error: null,
      };
    } catch (e) {
      return { error: formatPasskeyError(e, 'register') };
    }
  },

  renamePasskey: async (passkeyId, friendlyName) => {
    if (!isSupabaseConfigured) {
      return { error: 'Supabase is not configured.' };
    }
    const cleanName = friendlyName.trim().slice(0, 120);
    if (!cleanName) {
      return { error: 'Enter a passkey name.' };
    }
    try {
      const { error } = await supabase.auth.passkey.update({
        passkeyId,
        friendlyName: cleanName,
      });
      if (error) {
        return { error: formatPasskeyError(error, 'manage') };
      }
      return { error: null };
    } catch (e) {
      return { error: formatPasskeyError(e, 'manage') };
    }
  },

  deletePasskey: async (passkeyId) => {
    if (!isSupabaseConfigured) {
      return { error: 'Supabase is not configured.' };
    }
    try {
      const { error } = await supabase.auth.passkey.delete({ passkeyId });
      if (error) {
        return { error: formatPasskeyError(error, 'manage') };
      }
      return { error: null };
    } catch (e) {
      return { error: formatPasskeyError(e, 'manage') };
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
        const msg = error.message || 'Sign in failed.';
        const emailNotConfirmed =
          /email not confirmed/i.test(msg) || (error as { code?: string }).code === 'email_not_confirmed';
        return { error: msg, emailNotConfirmed };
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

  /* ─── SIGN UP WITH PASSWORD (OTP-ONLY VERIFICATION) ─── */
  signUpWithPassword: async (email, password, metadata) => {
    if (!isSupabaseConfigured) {
      return { error: 'Supabase is not configured.' };
    }

    const cleanEmail = email.trim().toLowerCase();
    try {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            owner_name: metadata?.owner_name || '',
            business_name: metadata?.business_name || '',
            business_type: metadata?.business_type || '',
            phone: metadata?.phone || '',
          },
        },
      });

      if (error) {
        const msg = error.message || 'Unable to create your account.';
        if (/rate limit|too many requests|security purposes/i.test(msg)) {
          return { error: 'Too many verification requests. Please wait a moment and try again.' };
        }
        return { error: msg };
      }

      if (data?.user && data.session) {
        await syncAccessTokenCookie().catch(() => {});
        const generation = sessionGeneration;
        await applyAuthenticatedSession(data.session, generation);
        return { error: null, user: get().user || undefined, isNewUser: true };
      }

      return { error: null, otpVerificationRequired: Boolean(data?.user) };
    } catch (e: any) {
      return { error: e?.message || 'Network error. Please try again.' };
    }
  },

  /* ─── VERIFY SIGNUP OTP (SUPABASE AUTH NATIVE TYPE: 'signup') ─── */
  verifySignupOtp: async (email, token) => {
    if (!isSupabaseConfigured) {
      return { error: 'Supabase is not configured.' };
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanToken = token.replace(/[^A-Za-z0-9]/g, '').trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { error: 'Please enter a valid email address.' };
    }
    if (cleanToken.length !== 8) {
      return { error: 'Please enter all 8 characters of your verification code.' };
    }

    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: cleanToken,
        type: 'signup',
      });

      if (error) {
        const msg = error.message || 'Verification failed.';
        if (/expired or is invalid/i.test(msg)) {
          return { error: 'Invalid or expired verification code. Check your 8-character code or request a new one.' };
        }
        if (/expired/i.test(msg)) {
          return { error: 'This verification code has expired. Please request a new code.' };
        }
        if (/invalid|token|otp/i.test(msg)) {
          return { error: 'Invalid or already-used verification code. Check the 8-character code or request a new one.' };
        }
        if (/rate limit|too many/i.test(msg)) {
          return { error: 'Too many verification attempts. Please wait a few minutes before trying again.' };
        }
        return { error: msg };
      }

      if (!data?.session || !data?.user) {
        return { error: 'Verification could not establish an active session. Please request a new code.' };
      }

      await syncAccessTokenCookie().catch(() => {});
      const generation = sessionGeneration;
      await applyAuthenticatedSession(data.session, generation);
      return { error: null, user: get().user || undefined, isNewUser: true };
    } catch (e: any) {
      return { error: e?.message || 'Network error while verifying code. Please try again.' };
    }
  },

  /* ─── RESEND SIGNUP OTP (SUPABASE AUTH NATIVE TYPE: 'signup') ─── */
  resendSignupOtp: async (email) => {
    if (!isSupabaseConfigured) {
      return { error: 'Supabase is not configured.' };
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { error: 'Please enter a valid email address.' };
    }

    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: cleanEmail,
      });

      if (error) {
        return { error: error.message || 'Failed to resend verification code.' };
      }

      return { error: null };
    } catch (e: any) {
      return { error: e?.message || 'Network error while resending code. Please try again.' };
    }
  },

  /* ─── LOGOUT ─── */
  logout: async () => {
    lastHydratedUserId = null;
  hydratingUserId = null;
  hydratingPromise = null;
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
      const res = await crmFetch<{ success: boolean; workflows?: Workflow[] }>('/api/workflows', {
        cache: 'no-store',
      });
      if (!res.ok || !Array.isArray(res.data?.workflows)) {
        if (res.error) console.error('[StarX] Fetch workflows error:', res.error);
        return;
      }

      if (get().user?.id !== user.id) return;
      const workflows = res.data.workflows;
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
    } catch (e) {
      console.error('[StarX] Fetch workflows exception:', e);
    }
  },

  /* ─── FETCH CHANNELS ─── */
  // Remains browser-side because connected_channels is strictly user-owned
  // (RLS: auth.uid() = user_id) and stores only masked connection metadata;
  // all mutations route through /api/integrations/channels/connect.
  fetchChannels: async () => {
    const user = get().user;
    if (!user || !isSupabaseConfigured) return;
    const myGen = ++channelsFetchGen;

    try {
      const { data, error } = await supabase
        .from('connected_channels')
        .select('id, channel_key, is_connected, credentials, last_synced')
        .eq('user_id', user.id);

      if (error) {
        console.error('[StarX] Fetch channels error:', error);
        return;
      }

      if (data && myGen === channelsFetchGen && get().user?.id === user.id) {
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
      const allowed = ['WhatsApp', 'SMS', 'Reviews', 'Web', 'Instagram'];
      if (!allowed.includes(channelKey)) {
        return { error: 'Unsupported channel key.' };
      }

      const res = await crmFetch<{ success?: boolean; metadata?: Record<string, string> }>(
        '/api/integrations/channels/connect',
        {
          method: 'POST',
          body: JSON.stringify({
            channelKey,
            credentials: isConnected ? credentials || {} : {},
            disconnect: !isConnected,
          }),
        }
      );

      if (!res.ok) {
        return { error: res.error || 'Failed to update integration connection.' };
      }

      await get().fetchChannels();
      get().addLog(
        'system',
        channelKey,
        isConnected ? 'Integration connected successfully.' : 'Integration disconnected.'
      );
      return { error: null };
    } catch {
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
    const res = await crmFetch<{ success: boolean; workflow?: Record<string, any> }>('/api/workflows', {
      method: 'POST',
      body: JSON.stringify({
        name: newWf.name.trim(),
        description: newWf.description,
        trigger: newWf.trigger,
        action: newWf.action,
        isActive: newWf.isActive,
        channel: newWf.channel,
        aiTone: newWf.aiTone,
        customPrompt: newWf.customPrompt,
        config: newWf.config || {},
      }),
    });
    if (!res.ok || !res.data?.workflow) {
      throw new Error(res.error || 'Could not save this workflow. Please try again.');
    }
    if (get().user?.id !== user.id) return;
    const wf = res.data.workflow;
    const saved: Workflow = {
      id: String(wf.id),
      editVersion: Number(wf.editVersion || 0),
      name: String(wf.name),
      description: String(wf.description || ''),
      trigger: String(wf.trigger || ''),
      action: String(wf.action || ''),
      isActive: wf.isActive === true,
      channel: wf.channel as Workflow['channel'],
      aiTone: wf.aiTone as Workflow['aiTone'],
      customPrompt: String(wf.customPrompt || ''),
      executionsCount: Number(wf.executionsCount || 0),
      successRate: Number(wf.successRate ?? 100),
      savedHours: Number(wf.savedHours || 0),
      config: wf.config || {},
    };
    set((state) => ({ workflows: [...state.workflows.filter(w => w.id !== saved.id), saved] }));
    get().addLog('system', saved.channel, `Deployed new workflow: "${saved.name}"`);
  },

  /* ─── UPDATE WORKFLOW ─── */
  updateWorkflow: async (id, updates, expectedVersion) => {
    const workflow = get().workflows.find((w) => w.id === id);
    const user = get().user;
    if (!user || !workflow) throw new Error('This workflow is unavailable. Reopen the workflow list.');

    const payload: Record<string, any> = {
      expectedVersion: expectedVersion ?? workflow.editVersion ?? 0,
    };
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.description !== undefined) payload.description = updates.description;
    if (updates.trigger !== undefined) payload.trigger = updates.trigger;
    if (updates.action !== undefined) payload.action = updates.action;
    if (updates.isActive !== undefined) payload.isActive = updates.isActive;
    if (updates.channel !== undefined) payload.channel = updates.channel;
    if (updates.aiTone !== undefined) payload.aiTone = updates.aiTone;
    if (updates.customPrompt !== undefined) payload.customPrompt = updates.customPrompt;
    if (updates.config !== undefined) payload.config = updates.config;

    const res = await crmFetch<{ success: boolean; workflow?: Record<string, any> }>(`/api/workflows/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (!res.ok || !res.data?.workflow) {
      throw new Error(
        res.status === 409
          ? 'This workflow changed in another tab or was removed. Copy your edits, then reload to review the latest version.'
          : res.error || 'Could not save this workflow. Please try again.'
      );
    }
    if (get().user?.id !== user.id) return;
    const wf = res.data.workflow;
    const saved: Workflow = {
      id: String(wf.id),
      editVersion: Number(wf.editVersion || 0),
      name: String(wf.name),
      description: String(wf.description || ''),
      trigger: String(wf.trigger || ''),
      action: String(wf.action || ''),
      isActive: wf.isActive === true,
      channel: wf.channel as Workflow['channel'],
      aiTone: wf.aiTone as Workflow['aiTone'],
      customPrompt: String(wf.customPrompt || ''),
      executionsCount: Number(wf.executionsCount || 0),
      successRate: Number(wf.successRate ?? 100),
      savedHours: Number(wf.savedHours || 0),
      config: wf.config || {},
    };
    set((state) => ({ workflows: state.workflows.map(w => w.id === id ? saved : w) }));
    get().addLog('system', saved.channel, `Updated workflow configuration: "${saved.name}"`);
  },

  /* ─── UNSUBSCRIBE LOGS CHANNEL ─── */
  unsubscribeLogsChannel: () => {
    executionLogsSubGen++;
    channelsFetchGen++;
    logsFetchGen++;
    chartFetchGen++;
    if (executionLogsChannel) {
      try {
        void supabase.removeChannel(executionLogsChannel);
      } catch {
        // ignore teardown errors
      }
      executionLogsChannel = null;
      executionLogsUserId = null;
    }
  },

  /* ─── FETCH & SUBSCRIBE TO LOGS ─── */
  // execution_logs has no organization_id column; it is strictly user-owned
  // (RLS: auth.uid() = user_id). Mutations route through POST /api/dashboard/logs.
  fetchLogs: async () => {
    const user = get().user;
    if (!user || !isSupabaseConfigured) return;
    const myGen = ++logsFetchGen;
    const targetUserId = user.id;

    try {
      // 1. Fetch recent logs
      const { data, error } = await supabase
        .from('execution_logs')
        .select('id, timestamp, type, channel, message')
        .eq('user_id', targetUserId)
        .order('timestamp', { ascending: false })
        .limit(50);

      if (myGen !== logsFetchGen || get().user?.id !== targetUserId) return;

      if (error) {
        console.error('[StarX] Fetch logs error:', error);
      } else if (data) {
        const dbLogs: SimulationLog[] = data.reverse().map(row => ({
          id: row.id,
          timestamp: new Date(row.timestamp).toLocaleTimeString(),
          type: row.type as SimulationLog['type'],
          channel: row.channel,
          message: row.message,
        }));
        set({ logs: dbLogs });
      }

      // 2. Subscribe to new logs via user-scoped Realtime channel (replace any previous subscription)
      if (typeof window === 'undefined') return;
      if (executionLogsChannel && executionLogsUserId === targetUserId) {
        return;
      }
      if (executionLogsChannel) {
        void supabase.removeChannel(executionLogsChannel);
        executionLogsChannel = null;
        executionLogsUserId = null;
      }
      const subGen = ++executionLogsSubGen;
      executionLogsUserId = targetUserId;
      executionLogsChannel = supabase
        .channel(`execution_logs:${targetUserId}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'execution_logs', filter: `user_id=eq.${targetUserId}` },
          (payload) => {
            if (subGen !== executionLogsSubGen || get().user?.id !== targetUserId) return;
            const row = payload.new;
            if (!row || !row.id) return;
            const newLog: SimulationLog = {
              id: row.id,
              timestamp: new Date(row.timestamp).toLocaleTimeString(),
              type: row.type as SimulationLog['type'],
              channel: row.channel,
              message: row.message,
            };
            set((state) => {
              if (state.logs.some((item) => item.id === newLog.id)) return state;
              return { logs: [...state.logs.slice(-49), newLog] }; // Keep last 50
            });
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
    const myGen = ++chartFetchGen;
    const targetUserId = user.id;

    try {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const { data, error } = await supabase
        .from('execution_logs')
        .select('timestamp')
        .eq('user_id', targetUserId)
        .eq('type', 'success')
        .gte('timestamp', sevenDaysAgo.toISOString());

      if (myGen !== chartFetchGen || get().user?.id !== targetUserId) return;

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
          const logDate = new Date(log.timestamp);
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
      const res = await crmFetch('/api/dashboard/logs', {
        method: 'POST',
        body: JSON.stringify({ type, channel, message }),
      });
      if (!res.ok) console.error('[StarX] Log insert error:', res.error);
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

if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  (window as any).__starx_auth_store = useAuthStore;
}
