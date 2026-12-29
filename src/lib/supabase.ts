import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://iotuxpcqewdzvqzncpad.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlvdHV4cGNxZXdkenZxem5jcGFkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzgzMjk4NjMsImV4cCI6MjA5MzkwNTg2M30.zCbvXj46AO1rbTxaWmi7wuolgdnVoHsz9Cd5UD2_PNU';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    '[StarX] Supabase environment variables are missing. Running in offline/demo mode.'
  );
}

const REALTIME_BACKOFF_STEPS_MS = [1000, 2000, 5000, 10000, 30000, 60000];

/** Bounded progressive backoff for Supabase Realtime reconnects (1s..60s cap). */
export function realtimeReconnectAfterMs(tries: number): number {
  const index = Math.min(Math.max(0, Math.floor(tries) - 1), REALTIME_BACKOFF_STEPS_MS.length - 1);
  return REALTIME_BACKOFF_STEPS_MS[index];
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    flowType: 'pkce',
  },
  realtime: {
    reconnectAfterMs: realtimeReconnectAfterMs,
  },
});

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
