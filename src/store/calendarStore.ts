import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { crmFetch } from '../lib/crm/crmApi';
import { Appointment, WorkingHours } from '../types/database';
import { useAuthStore } from './authStore';

interface CalendarState {
  appointments: Appointment[];
  workingHours: WorkingHours[];
  isLoading: boolean;
  loadError: string | null;
  organizationId: string | null;
  selectedDate: Date;

  fetchAppointments: () => Promise<void>;
  createAppointment: (
    apt: Omit<Appointment, 'id' | 'user_id' | 'created_at' | 'updated_at'>
  ) => Promise<{ appointment: Appointment | null; conflictError?: string; error: string | null }>;
  updateAppointmentStatus: (id: string, status: Appointment['status']) => Promise<{ error: string | null }>;
  deleteAppointment: (id: string) => Promise<{ error: string | null }>;
  setSelectedDate: (date: Date) => void;
}

// Tracks in-flight external sync helper without blocking UI
async function postExternalCalendarAction(payload: Record<string, any>) {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    await fetch('/api/integrations/calendar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    console.warn('[CalendarStore] External calendar sync skipped:', err);
  }
}

export const useCalendarStore = create<CalendarState>((set, get) => ({
  appointments: [],
  workingHours: [],
  isLoading: false,
  loadError: null,
  organizationId: null,
  selectedDate: new Date(),

  fetchAppointments: async () => {
    const userId = useAuthStore.getState().user?.id;
    if (!userId) return;

    set({ appointments: [], organizationId: null, isLoading: true, loadError: null });
    const result = await crmFetch<{ appointments: Appointment[]; organizationId: string | null }>('/api/appointments', { cache: 'no-store' });
    if (useAuthStore.getState().user?.id !== userId) return;
    if (!result.ok || !Array.isArray(result.data?.appointments)) {
      set({ isLoading: false, loadError: result.error || 'Could not load appointments.' });
      return;
    }
    set({ appointments: result.data.appointments, organizationId: result.data.organizationId, isLoading: false });
  },

  createAppointment: async (aptData) => {
    const userId = useAuthStore.getState().user?.id;
    if (!userId) return { appointment: null, error: 'User not logged in' };

    const result = await crmFetch<{ appointment: Appointment }>('/api/appointments', {
      method: 'POST',
      body: JSON.stringify({
        customer_name: aptData.customer_name,
        customer_phone: aptData.customer_phone,
        customer_email: aptData.customer_email,
        service_name: aptData.service_name,
        start_time: aptData.start_time,
        end_time: aptData.end_time,
        timezone: aptData.timezone,
        status: aptData.status,
        notes: aptData.notes,
      }),
    });
    const appointment = result.data?.appointment;
    if (!result.ok || !appointment?.id) {
      const error = result.error || 'Could not save this appointment.';
      return { appointment: null, conflictError: result.status === 409 ? error : undefined, error };
    }
    if (useAuthStore.getState().user?.id === userId) {
      set((state) => ({
        appointments: [...state.appointments.filter((item) => item.id !== appointment.id), appointment]
          .sort((left, right) => Date.parse(left.start_time) - Date.parse(right.start_time)),
        organizationId: appointment.organization_id || state.organizationId,
      }));
    }
    return { appointment, error: null };
  },

  updateAppointmentStatus: async (id, status) => {
    try {
      const result = await crmFetch<{ appointment: Appointment }>(`/api/appointments/${encodeURIComponent(id)}`, {
        method: 'PATCH', body: JSON.stringify({ status }),
      });
      if (!result.ok || !result.data?.appointment) {
        return { error: result.error || 'The appointment is no longer available in this workspace.' };
      }
      set((state) => ({
        appointments: state.appointments.map((a) => (a.id === id ? { ...a, ...result.data!.appointment } : a)),
      }));
      if (status === 'cancelled') {
        void postExternalCalendarAction({ action: 'cancel_appointment', appointmentId: id });
      }
      return { error: null };
    } catch (err: any) {
      return { error: err.message };
    }
  },

  deleteAppointment: async (id) => {
    try {
      const { data, error } = await supabase.from('appointments').delete().eq('id', id).select('id').maybeSingle();
      if (error) throw error;
      if (!data) return { error: 'The appointment could not be removed from this workspace.' };
      set((state) => ({
        appointments: state.appointments.filter((a) => a.id !== id),
      }));
      void postExternalCalendarAction({ action: 'cancel_appointment', appointmentId: id });
      return { error: null };
    } catch (err: any) {
      return { error: err.message };
    }
  },

  setSelectedDate: (date) => set({ selectedDate: date }),
}));
