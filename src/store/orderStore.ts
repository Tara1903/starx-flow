import { create } from 'zustand';
import { Order } from '../types/database';
import { crmFetch } from '../lib/crm/crmApi';
import { createIdempotencyKey } from '../lib/idempotency';

interface OrderState {
  orders: Order[];
  organizationId: string | null;
  nextPage: number | null;
  isLoading: boolean;
  hasFetched: boolean;
  error: string | null;
  fetchOrders: () => Promise<void>;
  loadMoreOrders: () => Promise<void>;
  createOrder: (orderData: {
    customerName: string;
    customerPhone?: string;
    customerEmail?: string;
    items: Array<{ name: string; quantity: number; price: number }>;
    idempotencyKey?: string;
  }) => Promise<{ success: boolean; error?: string; deduplicated?: boolean }>;
  updateOrderStatus: (orderId: string, status: Order['status']) => Promise<boolean>;
}

export const DEFAULT_ORDERS: Order[] = [];

export const useOrderStore = create<OrderState>((set, get) => ({
  orders: [],
  organizationId: null,
  nextPage: null,
  isLoading: false,
  hasFetched: false,
  error: null,
  fetchOrders: async () => {
    set({ orders: [], nextPage: null, isLoading: true, error: null });
    const result = await crmFetch<{ orders: Order[]; organizationId: string; nextPage: number | null }>(
      '/api/orders', { cache: 'no-store' }
    );
    if (!result.ok || !result.data) {
      set({ hasFetched: true, isLoading: false, error: result.error || 'Could not load orders.' });
      return;
    }
    set({
      orders: result.data.orders,
      organizationId: result.data.organizationId,
      nextPage: result.data.nextPage,
      hasFetched: true,
      isLoading: false,
      error: null,
    });
  },
  loadMoreOrders: async () => {
    const page = get().nextPage;
    if (!page || get().isLoading) return;
    set({ isLoading: true, error: null });
    const result = await crmFetch<{ orders: Order[]; organizationId: string; nextPage: number | null }>(
      `/api/orders?page=${page}`, { cache: 'no-store' }
    );
    if (!result.ok || !result.data || result.data.organizationId !== get().organizationId) {
      set({ isLoading: false, error: result.error || 'Could not load more orders.' });
      return;
    }
    set(state => ({
      orders: [...state.orders, ...result.data!.orders.filter(order => !state.orders.some(existing => existing.id === order.id))],
      nextPage: result.data!.nextPage,
      isLoading: false,
    }));
  },
  createOrder: async (orderData) => {
    const idempotencyKey = orderData.idempotencyKey || createIdempotencyKey('ord');
    const result = await crmFetch<{ order: Order; deduplicated: boolean }>('/api/orders', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({
        customerName: orderData.customerName,
        customerPhone: orderData.customerPhone,
        customerEmail: orderData.customerEmail,
        items: orderData.items,
      }),
    });
    if (!result.ok || !result.data?.order) {
      const error = result.error || 'Could not create order.';
      set({ error });
      return { success: false, error };
    }
    const order = result.data.order;
    if ((order.organization_id ?? order.user_id) === get().organizationId) {
      set(state => ({
        orders: state.orders.some(existing => existing.id === order.id)
          ? state.orders : [order, ...state.orders],
        error: null,
      }));
    }
    return { success: true, deduplicated: Boolean(result.data.deduplicated) };
  },
  updateOrderStatus: async (orderId, status) => {
    const result = await crmFetch<{ order: Order }>('/api/orders', {
      method: 'PATCH',
      body: JSON.stringify({ orderId, status }),
    });
    if (!result.ok || !result.data?.order) {
      set({ error: result.error || 'Could not update order.' });
      return false;
    }
    set(state => ({
      orders: state.orders.map(order => order.id === orderId ? result.data!.order : order),
      error: null,
    }));
    return true;
  },
}));
