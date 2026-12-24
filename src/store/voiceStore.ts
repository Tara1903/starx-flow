import { create } from 'zustand';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { type Call } from './authStore';
import { VOICE_AI_SIMULATION_ENABLED } from '../lib/featureFlags';

interface VoiceState {
  calls: Call[];
  fetchCalls: () => Promise<void>;
  addCall: (call: Omit<Call, 'id' | 'createdAt'>) => Promise<void>;
  updateCall: (id: string, updates: Partial<Call>) => Promise<void>;
  resetVoiceStore: () => void;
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

export const DEFAULT_VOICE_CALLS: Call[] = [];

export const useVoiceStore = create<VoiceState>((set, get) => ({
  calls: [],

  fetchCalls: async () => {
    // D-603: Do not issue network or database calls when Voice AI simulation is disabled.
    if (!VOICE_AI_SIMULATION_ENABLED || !isSupabaseConfigured) {
      set({ calls: [] });
      return;
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) {
      set({ calls: [] });
      return;
    }

    try {
      const { data, error } = await supabase
        .from('calls')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('[StarX] Fetch calls error:', error);
        set({ calls: get().calls });
        return;
      }

      if (Array.isArray(data)) {
        set({ calls: data.map(dbRowToCall) });
      }
    } catch (e) {
      console.error('[StarX] Fetch calls exception:', e);
      set({ calls: get().calls });
    }
  },

  addCall: async (call) => {
    // Simulation calls stay in local store only when disabled; real telephony writes occur server-side only.
    if (!VOICE_AI_SIMULATION_ENABLED) {
      return;
    }
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    const tempId = `call-${Date.now()}`;
    const fresh: Call = {
      ...call,
      id: tempId,
      createdAt: new Date().toISOString(),
    };
    set((state) => ({ calls: [fresh, ...state.calls] }));

    if (isSupabaseConfigured && userId) {
      const { data, error } = await supabase
        .from('calls')
        .insert({
          user_id: userId,
          lead_id: call.leadId,
          customer_name: call.customerName,
          customer_phone: call.customerPhone,
          direction: call.direction,
          status: call.status,
          duration_seconds: call.durationSeconds,
          recording_url: call.recordingUrl,
          transcription: call.transcription,
          summary: call.summary,
          sentiment: call.sentiment,
          call_memory: call.callMemory,
        })
        .select()
        .single();

      if (data) {
        set((state) => ({
          calls: state.calls.map((c) => (c.id === tempId ? dbRowToCall(data) : c)),
        }));
      }
      if (error) console.error('[StarX] Add call error:', error);
    }
  },

  updateCall: async (id, updates) => {
    if (!VOICE_AI_SIMULATION_ENABLED) {
      return;
    }
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    const previous = get().calls;
    const dbUpdates: Record<string, unknown> = {};
    if (updates.leadId !== undefined) dbUpdates.lead_id = updates.leadId;
    if (updates.customerName !== undefined) dbUpdates.customer_name = updates.customerName;
    if (updates.customerPhone !== undefined) dbUpdates.customer_phone = updates.customerPhone;
    if (updates.direction !== undefined) dbUpdates.direction = updates.direction;
    if (updates.status !== undefined) dbUpdates.status = updates.status;
    if (updates.durationSeconds !== undefined) dbUpdates.duration_seconds = updates.durationSeconds;
    if (updates.recordingUrl !== undefined) dbUpdates.recording_url = updates.recordingUrl;
    if (updates.transcription !== undefined) dbUpdates.transcription = updates.transcription;
    if (updates.summary !== undefined) dbUpdates.summary = updates.summary;
    if (updates.sentiment !== undefined) dbUpdates.sentiment = updates.sentiment;
    if (updates.callMemory !== undefined) dbUpdates.call_memory = updates.callMemory;

    set((state) => ({
      calls: state.calls.map((c) => (c.id === id ? { ...c, ...updates } : c)),
    }));

    if (isSupabaseConfigured && userId) {
      const { error } = await supabase
        .from('calls')
        .update(dbUpdates)
        .eq('id', id)
        .eq('user_id', userId);

      if (error) {
        console.error('[StarX] Update call error:', error);
        set({ calls: previous });
      }
    }
  },

  resetVoiceStore: () => {
    set({ calls: [] });
  },
}));
