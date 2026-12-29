"use client";

import React, { useState, useEffect, useMemo } from "react";
import { ShoppingBag, Search, Plus, Clock, RefreshCw, DollarSign, X } from "lucide-react";
import { useOrderStore } from "../../store/orderStore";
import { ContextualQuotaBanner } from "../../components/commercial/ContextualQuotaBanner";
import { useEntitlements } from "../../components/commercial/useEntitlements";
import { useOptionalWorkspaceContext } from "../../components/workspace/WorkspaceContextProvider";
import { useToastStore } from "../../store/toastStore";
import {
  CONSOLE_PANEL,
  CONSOLE_INPUT,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_HEADING,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_WARN,
  CONSOLE_BADGE_INFO,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BADGE_DANGER,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";
import { Order } from "../../types/database";
import { createIdempotencyKey } from "../../lib/idempotency";
import {
  GlassButton,
  GlassModal,
  GlassSkeleton,
  EmptyState,
  ErrorState,
  CopyButton,
  ResponsiveDataTable,
  type DataColumn,
} from "../../components/ui";

export function OrdersSection() {
  const {
    orders,
    nextPage,
    isLoading,
    hasFetched,
    error,
    fetchOrders,
    loadMoreOrders,
    createOrder,
    updateOrderStatus,
  } = useOrderStore();
  const pushToast = useToastStore((s) => s.pushToast);
  const { snapshot: entSnapshot } = useEntitlements();
  const workspaceCtx = useOptionalWorkspaceContext();
  const isReadOnly = Boolean(entSnapshot?.entitlements?.isReadOnly);

  const formatMoney = (amount: number) =>
    workspaceCtx
      ? workspaceCtx.formatWorkspaceCurrency(amount)
      : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
  const formatDate = (value: string) =>
    workspaceCtx
      ? workspaceCtx.formatWorkspaceDate(value, { day: "2-digit", month: "short", year: "numeric" })
      : new Date(value).toLocaleDateString("en-US", { day: "2-digit", month: "short", year: "numeric" });

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [items, setItems] = useState<Array<{ name: string; quantity: number; price: number }>>([
    { name: "", quantity: 1, price: 0 },
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingKey, setPendingKey] = useState<string>(() => createIdempotencyKey("ord"));

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const targetOrderId = params.get("orderId");
    if (targetOrderId) {
      const match = orders.find((o) => o.id === targetOrderId);
      if (match) setSearch(match.order_number);
    }
  }, [orders]);

  useEffect(() => {
    fetchOrders();
    const onWorkspaceChanged = () => {
      setSearch("");
      void fetchOrders();
    };
    window.addEventListener("starx:workspace-changed", onWorkspaceChanged);
    return () => window.removeEventListener("starx:workspace-changed", onWorkspaceChanged);
  }, [fetchOrders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const matchesSearch =
        o.order_number.toLowerCase().includes(search.toLowerCase()) ||
        o.customer_name.toLowerCase().includes(search.toLowerCase()) ||
        (o.customer_phone && o.customer_phone.includes(search));
      const matchesStatus = statusFilter === "all" || o.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [orders, search, statusFilter]);

  const openOrderValue = useMemo(() => {
    return orders
      .filter((o) => o.status !== "cancelled" && o.payment_status === "unpaid")
      .reduce((acc, curr) => acc + Number(curr.total_amount), 0);
  }, [orders]);

  const pendingOrders = useMemo(() => {
    return orders.filter((o) => o.status === "pending" || o.status === "processing").length;
  }, [orders]);

  const handleAddItemRow = () => {
    setItems((prev) => [...prev, { name: "", quantity: 1, price: 0 }]);
  };

  const handleRemoveItemRow = (idx: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleItemChange = (index: number, field: "name" | "quantity" | "price", val: string | number) => {
    setItems((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: val };
      return copy;
    });
  };

  const calculatedTotal = useMemo(() => {
    return items.reduce((acc, it) => acc + (Number(it.price) || 0) * (Number(it.quantity) || 1), 0);
  }, [items]);

  const handleOpenNewModal = () => {
    setPendingKey(createIdempotencyKey("ord"));
    setIsModalOpen(true);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || items.some((it) => !it.name.trim()) || isSubmitting) return;

    setIsSubmitting(true);
    const res = await createOrder({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim() || undefined,
      customerEmail: customerEmail.trim() || undefined,
      items,
      idempotencyKey: pendingKey,
    });

    setIsSubmitting(false);
    if (!res.success) {
      pushToast({
        title: "Order creation failed",
        description: res.error || "Please retry — duplicate protection active.",
        tone: "error",
      });
      return;
    }

    pushToast({
      title: res.deduplicated ? "Order already synced" : "Order created",
      description: `${customerName.trim()} (${formatMoney(calculatedTotal)})`,
      tone: "success",
    });

    setIsModalOpen(false);
    setCustomerName("");
    setCustomerPhone("");
    setCustomerEmail("");
    setItems([{ name: "", quantity: 1, price: 0 }]);
    setPendingKey(createIdempotencyKey("ord"));
  };

  const columns: DataColumn<Order>[] = [
    {
      key: "order_number",
      header: "Order #",
      render: (o) => (
        <div className="flex items-center gap-2">
          <span className="font-mono font-medium text-ink">{o.order_number}</span>
          <CopyButton
            value={o.order_number}
            label=""
            copiedLabel=""
            toastTitle={`Copied ${o.order_number}`}
            className="min-h-[26px] px-2 py-1"
          />
        </div>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      render: (o) => (
        <div>
          <div className="font-medium text-ink">{o.customer_name}</div>
          <div className="text-[11px] text-ink-muted">
            {o.customer_phone || o.customer_email || "No contact"}
          </div>
        </div>
      ),
    },
    {
      key: "items",
      header: "Items",
      render: (o) => (
        <div className="max-w-xs truncate text-ink-secondary">
          {o.items?.map((it) => `${it.quantity}x ${it.name}`).join(", ") || "—"}
        </div>
      ),
    },
    {
      key: "total",
      header: "Total",
      render: (o) => (
        <span className="font-medium text-selected tabular-nums">
          {formatMoney(o.total_amount)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Order status",
      render: (o) => (
        <select
          aria-label={`Order status for ${o.order_number}`}
          value={o.status}
          onChange={async (e) => {
            const ok = await updateOrderStatus(o.id, e.target.value as Order["status"]);
            if (!ok) pushToast({ title: "Status update failed", tone: "error" });
          }}
          className={cn(
            CONSOLE_INPUT,
            "px-2.5 py-1 text-xs cursor-pointer",
            o.status === "completed" && CONSOLE_BADGE_LIVE,
            o.status === "processing" && CONSOLE_BADGE_INFO,
            o.status === "pending" && CONSOLE_BADGE_WARN,
            o.status === "cancelled" && CONSOLE_BADGE_DANGER
          )}
        >
          <option value="pending" className="bg-canvas-alt">Pending</option>
          <option value="processing" className="bg-canvas-alt">Processing</option>
          <option value="completed" className="bg-canvas-alt">Completed</option>
          <option value="cancelled" className="bg-canvas-alt">Cancelled</option>
        </select>
      ),
    },
    {
      key: "payment",
      header: "Payment",
      render: (o) => (
        <span
          aria-label={`Recorded payment status for ${o.order_number}: ${o.payment_status}; settlement unverified`}
          className={cn(
            "px-2.5 py-1 text-xs",
            o.payment_status === "paid" && CONSOLE_BADGE_LIVE,
            o.payment_status === "unpaid" && CONSOLE_BADGE_WARN,
            o.payment_status === "refunded" && CONSOLE_BADGE_MUTED
          )}
        >
          {o.payment_status === "unpaid" ? "Unpaid" : `Recorded ${o.payment_status} · unverified`}
        </span>
      ),
    },
    {
      key: "date",
      header: "Date",
      align: "right",
      render: (o) => (
        <span className="text-ink-muted text-xs tabular-nums">
          {formatDate(o.created_at)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6 select-none tabular-nums">
      <ContextualQuotaBanner resource="orders_per_month" label="Monthly Orders" />
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
        <h1 className={CONSOLE_HEADING}>Orders</h1>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            Track customer orders and fulfillment. Payment settlement is not verified here.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenNewModal}
          disabled={isReadOnly}
          className={cn(CONSOLE_BTN_PRIMARY, "disabled:opacity-50 disabled:cursor-not-allowed")}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Create Order</span>
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
        <div className={cn(CONSOLE_PANEL, "col-span-2 sm:col-span-1 p-3.5 sm:p-5")}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Open order value (loaded)</span>
            <DollarSign className="w-4 h-4 text-ink-muted" strokeWidth={1.65} />
          </div>
          <div className="text-[28px] font-semibold text-ink tracking-[-0.02em] mt-2 leading-none">
            {formatMoney(openOrderValue)}
          </div>
          <p className="text-xs text-ink-muted mt-2">Unpaid orders, not settled revenue</p>
        </div>

        <div className={cn(CONSOLE_PANEL, "p-3.5 sm:p-5")}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Pending fulfillment (loaded)</span>
            <Clock className="w-4 h-4 text-ink-muted" strokeWidth={1.65} />
          </div>
          <div className="text-[28px] font-semibold text-ink tracking-[-0.02em] mt-2 leading-none">
            {pendingOrders}
          </div>
          <p className="text-xs text-ink-muted mt-2">Pending or processing</p>
        </div>

        <div className={cn(CONSOLE_PANEL, "p-3.5 sm:p-5")}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Loaded orders</span>
            <ShoppingBag className="w-4 h-4 text-ink-muted" strokeWidth={1.65} />
          </div>
          <div className="text-[28px] font-semibold text-ink tracking-[-0.02em] mt-2 leading-none">
            {orders.length}
          </div>
          <p className="text-xs text-ink-muted mt-2">Workspace records</p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search orders"
            placeholder="Search order #, customer, or phone"
            className={cn(CONSOLE_INPUT, "w-full min-h-[42px] sm:min-h-0 pl-9 pr-4 py-2 text-base md:text-sm")}
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter order statuses"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={cn(CONSOLE_INPUT, "flex-1 sm:flex-initial min-h-[42px] sm:min-h-0 text-base md:text-xs px-3 py-2 cursor-pointer")}
          >
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="processing">Processing</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <button
            type="button"
            onClick={() => fetchOrders()}
            aria-label="Refresh orders"
            className={CONSOLE_BTN_SECONDARY}
          >
            <RefreshCw className={cn("w-3.5 h-3.5", isLoading && "animate-spin")} />
          </button>
        </div>
      </div>

      {error ? (
        <ErrorState
          title="Unable to load workspace orders"
          message={error}
          onRetry={() => fetchOrders()}
        />
      ) : isLoading && !hasFetched ? (
        <GlassSkeleton variant="table-rows" count={4} />
      ) : (
        <ResponsiveDataTable
          data={filteredOrders}
          columns={columns}
          getRowKey={(o) => o.id}
          tableLabel="Workspace orders"
          emptyState={
            <EmptyState
              icon={<ShoppingBag className="w-5 h-5 text-ink-muted" />}
              title={search || statusFilter !== "all" ? "No matching orders" : "No orders recorded"}
              description={
                search || statusFilter !== "all"
                  ? "Adjust your search or status filter"
                  : "Create a workspace order to track fulfillment"
              }
              actionLabel={search || statusFilter !== "all" ? "Clear filters" : "Create Order"}
              onAction={() => {
                if (search || statusFilter !== "all") {
                  setSearch("");
                  setStatusFilter("all");
                } else {
                  handleOpenNewModal();
                }
              }}
            />
          }
          renderMobileCard={(o) => (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono font-medium text-ink text-sm">
                    {o.order_number}
                  </span>
                  <div className="text-ink-secondary text-xs mt-0.5">{o.customer_name}</div>
                </div>
                <span className="font-medium text-selected text-sm">
                  {formatMoney(o.total_amount)}
                </span>
              </div>
              <p className="text-xs text-ink-muted line-clamp-2">
                {o.items?.map((it) => `${it.quantity}x ${it.name}`).join(", ") || "—"}
              </p>
              <p className="text-xs text-ink-muted">
                Payment: {o.payment_status === "unpaid" ? "unpaid" : `recorded ${o.payment_status}, settlement unverified`}
              </p>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-divider">
                <select
                  aria-label={`Order status for ${o.order_number}`}
                  value={o.status}
                  onChange={async (e) => {
                    const ok = await updateOrderStatus(o.id, e.target.value as Order["status"]);
                    if (!ok) pushToast({ title: "Status update failed", tone: "error" });
                  }}
                  className={cn(CONSOLE_INPUT, "px-2.5 py-1.5 text-xs")}
                >
                  <option value="pending">Pending</option>
                  <option value="processing">Processing</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
                <span className="text-xs text-ink-muted">{formatDate(o.created_at)}</span>
              </div>
            </div>
          )}
        />
      )}

      {nextPage && (
        <button type="button" disabled={isLoading} onClick={() => void loadMoreOrders()} className={CONSOLE_BTN_SECONDARY}>
          Load more orders
        </button>
      )}

      <GlassModal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        maxWidth="lg"
        title={
          <span className="flex items-center gap-2 text-sm font-semibold">
            <ShoppingBag className="w-4 h-4 text-ink-secondary" />
            <span>Create customer order</span>
          </span>
        }
        subtitle="Idempotency protected against accidental duplicate submissions"
      >
        <form onSubmit={handleSubmitOrder} className="p-5 space-y-4 text-xs">
          <div>
            <label className="block text-ink-secondary font-medium mb-1.5">Customer name *</label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="E.g. Charlotte Müller"
              required
              className={cn(CONSOLE_INPUT, "w-full px-3.5 py-2 text-xs sm:text-sm")}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-ink-secondary font-medium mb-1.5">Phone</label>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="+49 152 0000000"
                className={cn(CONSOLE_INPUT, "w-full px-3.5 py-2 text-xs sm:text-sm")}
              />
            </div>
            <div>
              <label className="block text-ink-secondary font-medium mb-1.5">Email</label>
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="customer@domain.de"
                className={cn(CONSOLE_INPUT, "w-full px-3.5 py-2 text-xs sm:text-sm")}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-ink-secondary font-medium">Items</label>
              <button
                type="button"
                onClick={handleAddItemRow}
                className="text-xs text-selected font-medium hover:underline cursor-pointer"
              >
                + Add item
              </button>
            </div>
            <div className="space-y-2 max-h-40 overflow-y-auto console-scroll pr-1">
              {items.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={item.name}
                    onChange={(e) => handleItemChange(idx, "name", e.target.value)}
                    placeholder="Service or item"
                    required
                    className={cn(CONSOLE_INPUT, "flex-1 px-2.5 py-2 text-xs min-w-0")}
                  />
                  <input
                    type="number"
                    min="1"
                    value={item.quantity}
                    onChange={(e) => handleItemChange(idx, "quantity", Number(e.target.value))}
                    className={cn(CONSOLE_INPUT, "w-14 px-2 py-2 text-xs text-center tabular-nums")}
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={item.price}
                    onChange={(e) => handleItemChange(idx, "price", Number(e.target.value))}
                    placeholder="Amount"
                    className={cn(CONSOLE_INPUT, "w-20 px-2 py-2 text-xs text-right tabular-nums")}
                  />
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveItemRow(idx)}
                      aria-label="Remove item row"
                      className="text-ink-muted hover:text-state-error-ink p-1.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-divider pt-4 flex items-center justify-between gap-3">
            <div className="tabular-nums">
              <span className="text-xs text-ink-muted">Total:</span>{" "}
              <span className="text-base font-semibold text-selected">
                {formatMoney(calculatedTotal)}
              </span>
            </div>
            <div className="flex gap-2">
              <GlassButton type="button" variant="secondary" size="sm" onClick={() => setIsModalOpen(false)}>
                Cancel
              </GlassButton>
              <GlassButton
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSubmitting}
                loadingText="Creating..."
              >
                Confirm order
              </GlassButton>
            </div>
          </div>
        </form>
      </GlassModal>
    </div>
  );
}
