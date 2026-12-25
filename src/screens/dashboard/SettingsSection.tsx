"use client";

import React, { useState, useEffect } from "react";
import {
  User, Building, Mail, Check, RefreshCw,
  Key, LogOut, Download, Trash2, ShieldCheck, Globe, AlertTriangle,
  Calendar, Instagram, MessageCircle, MessageSquare, CheckCircle2, ExternalLink, Layers, Unlink, CreditCard,
  FileSignature, Plus, Copy, Fingerprint, ListChecks
} from "lucide-react";
import { type RegisteredPasskey, isPasskeySupported } from "../../lib/auth/passkey";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { useAuthStore } from "../../store/authStore";
import { useBillingStore } from "../../store/billingStore";
import {
  getPlanById,
  isSinglePlatformChannelAvailable,
  PLATFORM_CHANNELS,
  PLATFORM_CHANNEL_LABELS,
  SINGLE_PLATFORM_CHANNEL_AVAILABILITY,
  type BillingCycle,
  type PlatformChannel,
} from "../../lib/plans";
import { getSettingsPlanActionMeta } from "../../lib/billing/planButtons";
import { getSupportMailto } from "../../lib/support";
import { useToastStore } from "../../store/toastStore";
import { crmFetch } from "../../lib/crm/crmApi";
import { PermissionGate, GlassModal, GlassButton } from "../../components/ui";
import { BillingMarketplacePanel } from "../../components/dashboard/BillingMarketplacePanel";
import { cn } from "../../lib/utils";
import { IndustrySelector } from "../../components/industries/IndustrySelector";
import { IntegrationHealthStatusBadge } from "../../components/integrations/IntegrationHealthStatusBadge";
import type {
  IntegrationHealthItem,
  WorkspaceIntegrationHealthReport,
} from "../../lib/integrations/healthService";
import {
  CONSOLE_PANEL,
  CONSOLE_SUBCARD,
  CONSOLE_INPUT,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_BTN_DANGER,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
  CONSOLE_HEADING,
  CONSOLE_SECTION_TITLE,
  CONSOLE_DIVIDER,
} from "../../lib/consoleSurface";

export function SettingsSection({ isBillingAdmin: isBillingAdminProp }: { isBillingAdmin?: boolean } = {}) {
  const user = useAuthStore((s) => s.user);
  const listPasskeys = useAuthStore((s) => s.listPasskeys);
  const registerPasskey = useAuthStore((s) => s.registerPasskey);
  const deletePasskey = useAuthStore((s) => s.deletePasskey);
  const [passkeys, setPasskeys] = useState<RegisteredPasskey[]>([]);
  const [passkeysLoading, setPasskeysLoading] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyLabelInput, setPasskeyLabelInput] = useState("");
  const [passkeyNotice, setPasskeyNotice] = useState<string | null>(null);
  const [passkeySupported, setPasskeySupported] = useState(true);
  const subscription = useBillingStore((s) => s.subscription);
  const invoices = useBillingStore((s) => s.invoices);
  const fetchSubscription = useBillingStore((s) => s.fetchSubscription);
  const fetchInvoices = useBillingStore((s) => s.fetchInvoices);
  const openCustomerPortal = useBillingStore((s) => s.openCustomerPortal);
  const createCheckout = useBillingStore((s) => s.createCheckout);
  const manageSubscription = useBillingStore((s) => s.manageSubscription);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [selectedSinglePlatform, setSelectedSinglePlatform] = useState<PlatformChannel>("web_chat");
  const [showSinglePlatformPicker, setShowSinglePlatformPicker] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [subscriptionActionLoading, setSubscriptionActionLoading] = useState<string | null>(null);
  const [name, setName] = useState(user?.name || "");
  const [businessName, setBusinessName] = useState(user?.businessName || "");
  const [businessType, setBusinessType] = useState(user?.businessType || "General Business");
  const [industryId, setIndustryId] = useState<string | null>(null);
  const [customIndustryId, setCustomIndustryId] = useState<string | null>(null);
  const [googleReviewUrl, setGoogleReviewUrl] = useState("");
  const [allowedOriginsText, setAllowedOriginsText] = useState("");
  const [staleLeadDays, setStaleLeadDays] = useState(7);
  const [reopeningChecklist, setReopeningChecklist] = useState(false);
  const [healthByKey, setHealthByKey] = useState<Record<string, IntegrationHealthItem>>({});
  const [healthChecking, setHealthChecking] = useState(false);
  const [workspaceTrialEnd, setWorkspaceTrialEnd] = useState<string | null>(null);
  const [usagePlan, setUsagePlan] = useState<string | null>(null);
  const [usageMetrics, setUsageMetrics] = useState<
    Record<string, { currentUsage: number; limit: number; percentUsed: number }>
  >({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [activeCalendars, setActiveCalendars] = useState<any[]>([]);
  const [googleCalendarOptions, setGoogleCalendarOptions] = useState<Array<{ id: string; name: string; isPrimary?: boolean }>>([]);
  const [googleCalendarsLoading, setGoogleCalendarsLoading] = useState(false);
  const [loadingIntegrations, setLoadingIntegrations] = useState(false);
  const [instagramConnected, setInstagramConnected] = useState(false);
  const [instagramPageId, setInstagramPageId] = useState("");
  const [showIgModal, setShowIgModal] = useState(false);
  const [igInputPageId, setIgInputPageId] = useState("");
  const [igInputToken, setIgInputToken] = useState("");
  const [igConnecting, setIgConnecting] = useState(false);
  const [messengerConnected, setMessengerConnected] = useState(false);
  const [messengerPageId, setMessengerPageId] = useState("");
  const [messengerPageName, setMessengerPageName] = useState("");
  const [showMessengerModal, setShowMessengerModal] = useState(false);
  const [messengerPageChoices, setMessengerPageChoices] = useState<
    Array<{ pageId: string; pageName: string; category?: string | null; hasInstagram: boolean; tasks: string[] }>
  >([]);
  const [selectedMessengerPageId, setSelectedMessengerPageId] = useState("");
  const [messengerSelectingPage, setMessengerSelectingPage] = useState(false);
  const [messengerPagesEmptyNotice, setMessengerPagesEmptyNotice] = useState(false);
  const [messengerPageEngagement, setMessengerPageEngagement] = useState<{
    fanCount: number | null;
    followersCount: number | null;
    recentPosts?: Array<{ id: string }>;
  } | null>(null);
  const [fbInputPageId, setFbInputPageId] = useState("");
  const [fbInputPageName, setFbInputPageName] = useState("");
  const [fbInputToken, setFbInputToken] = useState("");
  const [fbConnecting, setFbConnecting] = useState(false);
  const [whatsappConnected, setWhatsappConnected] = useState(false);
  const [whatsappLabel, setWhatsappLabel] = useState("");
  const [catalogConnected, setCatalogConnected] = useState(false);
  const [catalogList, setCatalogList] = useState<any[]>([]);
  const [catalogProductCount, setCatalogProductCount] = useState(0);
  const [catalogPreviewProducts, setCatalogPreviewProducts] = useState<any[]>([]);
  const [showCatalogModal, setShowCatalogModal] = useState(false);
  const [catalogInputToken, setCatalogInputToken] = useState("");
  const [catalogInputId, setCatalogInputId] = useState("");
  const [catalogBusy, setCatalogBusy] = useState(false);
  const [catalogSyncing, setCatalogSyncing] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ type: "success" | "error" | "info"; message: string } | null>(null);
  const [intakeTemplates, setIntakeTemplates] = useState<any[]>([]);
  const [intakeRequests, setIntakeRequests] = useState<any[]>([]);
  const [newIntakeTitle, setNewIntakeTitle] = useState("");
  const [newIntakeCategory, setNewIntakeCategory] = useState<"waiver" | "health_intake" | "consent">("waiver");
  const [intakeCustomerName, setIntakeCustomerName] = useState("");
  const [intakeTemplateId, setIntakeTemplateId] = useState("");
  const [issuedIntakeLink, setIssuedIntakeLink] = useState<string | null>(null);
  const [viewedSubmission, setViewedSubmission] = useState<any | null>(null);

  const isBillingAdmin = isBillingAdminProp ?? user?.role?.toLowerCase() === "owner";

  const notify = (type: "success" | "error" | "info", message: string) => {
    setActionNotice({ type, message });
    useToastStore.getState().pushToast({
      tone: type,
      title: type === "error" ? "Action failed" : type === "success" ? "Saved" : "Notice",
      description: message,
    });
    setTimeout(() => setActionNotice(null), 5000);
  };

  const handleOpenPortal = async () => {
    setPortalLoading(true);
    const res = await openCustomerPortal();
    setPortalLoading(false);
    if (res.error) {
      notify("error", res.error);
    }
  };

  const handleCheckout = async (planId: string, selectedPlatform?: PlatformChannel) => {
    setCheckoutLoading(planId);
    const res = await createCheckout(planId, billingCycle, selectedPlatform);
    setCheckoutLoading(null);
    if (res.error) {
      notify("error", res.error);
    }
  };

  const handleSubscriptionMutation = async (
    action: "upgrade" | "downgrade" | "cancel" | "resume",
    options?: { planId?: string; selectedPlatform?: PlatformChannel; cancelMode?: "scheduled" | "immediate" },
  ) => {
    const key = options?.planId ? `${action}:${options.planId}` : action;
    setSubscriptionActionLoading(key);
    const res = await manageSubscription(action, {
      planId: options?.planId,
      billingCycle,
      selectedPlatform: options?.selectedPlatform,
      cancelMode: options?.cancelMode,
    });
    setSubscriptionActionLoading(null);
    if (res.error) {
      notify("error", res.error);
      return;
    }
    notify("success", action === "cancel" ? "Subscription cancellation updated." : "Subscription updated.");
    fetchInvoices();
  };

  useEffect(() => {
    setPasskeySupported(isPasskeySupported());
    if (!user?.id) return;
    let active = true;
    setPasskeysLoading(true);
    void listPasskeys().then((res) => {
      if (!active) return;
      if (!res.error) setPasskeys(res.passkeys);
      setPasskeysLoading(false);
    });
    return () => {
      active = false;
    };
  }, [user?.id, listPasskeys]);

  const handleRegisterPasskey = async () => {
    if (passkeyBusy) return;
    setPasskeyBusy(true);
    setPasskeyNotice(null);
    const res = await registerPasskey(passkeyLabelInput || undefined);
    setPasskeyBusy(false);
    if (res.error) {
      setPasskeyNotice(res.error);
      notify("error", res.error);
      return;
    }
    setPasskeyLabelInput("");
    if (res.passkey) {
      setPasskeys((prev) => [res.passkey!, ...prev.filter((p) => p.id !== res.passkey!.id)]);
    } else {
      const refreshed = await listPasskeys();
      if (!refreshed.error) setPasskeys(refreshed.passkeys);
    }
    notify("success", "Passkey registered for passwordless biometric sign-in.");
  };

  const handleDeletePasskey = async (passkeyId: string) => {
    if (passkeyBusy) return;
    setPasskeyBusy(true);
    setPasskeyNotice(null);
    const res = await deletePasskey(passkeyId);
    setPasskeyBusy(false);
    if (res.error) {
      setPasskeyNotice(res.error);
      notify("error", res.error);
      return;
    }
    setPasskeys((prev) => prev.filter((p) => p.id !== passkeyId));
    notify("success", "Passkey removed from your account.");
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const urlPlan = params.get("plan")?.trim().toLowerCase();
    const urlChannel = params.get("channel")?.trim().toLowerCase() as PlatformChannel | undefined;
    const storedChannel = window.localStorage.getItem("starx_selected_single_platform")?.trim().toLowerCase() as PlatformChannel | undefined;
    const subChannel = subscription?.selectedPlatform || undefined;
    const candidate = [urlChannel, subChannel, storedChannel].find(
      (ch): ch is PlatformChannel => Boolean(ch && PLATFORM_CHANNELS.includes(ch) && isSinglePlatformChannelAvailable(ch)),
    );
    if (candidate) setSelectedSinglePlatform(candidate);
    if (urlPlan === "single_platform" || urlChannel) {
      setShowSinglePlatformPicker(true);
    }
  }, [subscription?.selectedPlatform]);

  const getAccessHeaders = async (): Promise<Record<string, string>> => {
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (token) {
        if (typeof document !== "undefined") {
          const secureFlag = window.location.protocol === "https:" ? "; Secure" : "";
          document.cookie = `sb-access-token=${encodeURIComponent(token)}; Path=/; Max-Age=3600; SameSite=Lax${secureFlag}`;
        }
        return { Authorization: `Bearer ${token}` };
      }
    } catch {
      // Fall back to existing cookies
    }
    return {};
  };

  useEffect(() => {
    fetchSubscription();
    fetchInvoices();
    async function loadIntegrations() {
      try {
        const headers = await getAccessHeaders();
        const res = await fetch("/api/integrations/calendar", { headers });
        if (res.ok) {
          const data = await res.json();
          if (data.calendars) setActiveCalendars(data.calendars);
        }
      } catch {
        // Fallback
      }

      try {
        const params = new URLSearchParams(window.location.search);
        const connectedProvider = params.get("connected");
        const oauthErr = params.get("error");
        const selectMessengerPage = params.get("selectMessengerPage");
        const messengerPagesParam = params.get("messengerPages");
        if (selectMessengerPage === "1") {
          const authHeaders = await getAccessHeaders();
          const choicesRes = await fetch("/api/integrations/messenger/select-page", {
            headers: authHeaders,
          }).catch(() => null);
          if (choicesRes?.ok) {
            const choicesData = await choicesRes.json();
            const list = Array.isArray(choicesData?.pages) ? choicesData.pages : [];
            setMessengerPageChoices(list);
            setMessengerPagesEmptyNotice(list.length === 0 || messengerPagesParam === "0");
            setSelectedMessengerPageId("");
          } else {
            setMessengerPageChoices([]);
            setMessengerPagesEmptyNotice(true);
          }
          setShowMessengerModal(true);
          params.delete("selectMessengerPage");
          params.delete("messengerPages");
          params.set("section", "settings");
          window.history.replaceState({}, "", `/dashboard?${params.toString()}`);
        } else if (connectedProvider) {
          notify(
            "success",
            connectedProvider === "google_calendar"
              ? "Google Calendar connected and syncing in real time."
              : connectedProvider === "microsoft_calendar"
                ? "Microsoft Outlook Calendar connected and syncing."
                : connectedProvider === "meta"
                  ? "Meta WhatsApp / Instagram channel connected."
                  : `Connected ${connectedProvider}.`
          );
          params.delete("connected");
          params.set("section", "settings");
          window.history.replaceState({}, "", `/dashboard?${params.toString()}`);
        } else if (oauthErr) {
          notify("error", `Connection error: ${oauthErr}`);
          params.delete("error");
          params.set("section", "settings");
          window.history.replaceState({}, "", `/dashboard?${params.toString()}`);
        }
      } catch {
        // Ignore URL cleanup errors
      }

      try {
        const [profRes, usageRes] = await Promise.all([
          crmFetch<{
            profile?: {
              name?: string;
              businessName?: string;
              businessType?: string;
              industryId?: string;
              customIndustryId?: string | null;
              googleReviewUrl?: string;
              trialEndsAt?: string | null;
              allowedWidgetOrigins?: string[];
              staleLeadDays?: number;
            };
          }>("/api/settings/profile"),
          crmFetch<{
            success: boolean;
            plan?: { id: string };
            summary?: { metrics?: Record<string, { currentUsage: number; limit: number; percentUsed: number }> };
          }>("/api/usage/summary"),
        ]);
        if (profRes.ok && profRes.data?.profile) {
          const p = profRes.data.profile;
          setWorkspaceTrialEnd(p.trialEndsAt || null);
          if (p.name) setName(p.name);
          if (p.businessName) setBusinessName(p.businessName);
          if (p.businessType) setBusinessType(p.businessType);
          if (p.industryId) setIndustryId(p.industryId);
          if (p.customIndustryId !== undefined) setCustomIndustryId(p.customIndustryId);
          if (p.googleReviewUrl !== undefined) setGoogleReviewUrl(p.googleReviewUrl || "");
          if (Array.isArray(p.allowedWidgetOrigins)) {
            setAllowedOriginsText(p.allowedWidgetOrigins.join(", "));
          }
          if (typeof p.staleLeadDays === "number" && p.staleLeadDays >= 1) {
            setStaleLeadDays(p.staleLeadDays);
          }
        }
        if (usageRes.ok && usageRes.data?.summary?.metrics) {
          setUsagePlan(usageRes.data.plan?.id || null);
          setUsageMetrics(usageRes.data.summary.metrics);
        }
      } catch {
        // Keep current store state if unavailable
      }

      try {
        const headers = await getAccessHeaders();
        const [igRes, fbRes, metaCredsRes, catRes] = await Promise.all([
          fetch("/api/integrations/instagram/connect", { headers }).catch(() => null),
          fetch("/api/integrations/messenger/connect", { headers }).catch(() => null),
          fetch("/api/meta/credentials", { headers }).catch(() => null),
          fetch("/api/integrations/catalog", { headers }).catch(() => null),
        ]);

        if (igRes?.ok) {
          const igData = await igRes.json();
          if (igData?.connected) {
            const label = igData.username || igData.pageId || igData.igAccountId || "connected";
            setInstagramConnected(true);
            setInstagramPageId(label);
          } else {
            setInstagramConnected(false);
            setInstagramPageId("");
          }
        }

        if (fbRes?.ok) {
          const fbData = await fbRes.json();
          if (fbData?.connected) {
            setMessengerConnected(true);
            setMessengerPageId(fbData.pageId || "");
            setMessengerPageName(fbData.pageName || fbData.accountName || fbData.pageId || "Connected");
            setMessengerPageEngagement(fbData.pageEngagement || null);
          } else {
            setMessengerConnected(false);
            setMessengerPageId("");
            setMessengerPageName("");
            setMessengerPageEngagement(null);
          }
        }

        if (metaCredsRes?.ok) {
          const metaData = await metaCredsRes.json();
          const wa = Array.isArray(metaData?.credentials)
            ? metaData.credentials.find((c: any) => c.provider === "whatsapp")
            : null;
          if (wa?.connected) {
            setWhatsappConnected(true);
            setWhatsappLabel(wa.accountName || wa.accountIdentifier || "Configured");
          }
        }

        if (catRes?.ok) {
          const catData = await catRes.json();
          setCatalogConnected(Boolean(catData?.connected));
          setCatalogList(Array.isArray(catData?.catalogs) ? catData.catalogs : []);
          setCatalogProductCount(Number(catData?.activeProductCount || 0));
          setCatalogPreviewProducts(Array.isArray(catData?.recentProducts) ? catData.recentProducts : []);
        }
      } catch {
        setInstagramConnected(false);
        setInstagramPageId("");
        setMessengerConnected(false);
        setMessengerPageId("");
        setMessengerPageName("");
      }
    }
    loadIntegrations();
  }, []);

  const refreshIntegrationHealth = async (probe = false) => {
    if (probe) setHealthChecking(true);
    try {
      const res = await crmFetch<{ success: boolean } & WorkspaceIntegrationHealthReport>(
        `/api/integrations/health${probe ? "?probe=true" : ""}`,
        { cache: "no-store" }
      );
      if (res.ok && Array.isArray(res.data?.integrations)) {
        const next: Record<string, IntegrationHealthItem> = {};
        for (const item of res.data.integrations) {
          next[item.key] = item;
        }
        setHealthByKey(next);
        if (probe) {
          notify(
            res.data.summary.attentionNeeded > 0 ? "info" : "success",
            `Integration check complete: ${res.data.summary.verified} verified, ${res.data.summary.attentionNeeded} needing attention.`
          );
        }
      }
    } finally {
      if (probe) setHealthChecking(false);
    }
  };

  useEffect(() => {
    void refreshIntegrationHealth(false);
  }, []);

  const handleConnectProvider = async (provider: "google" | "microsoft") => {
    setLoadingIntegrations(true);
    try {
      const headers = await getAccessHeaders();
      const res = await fetch(`/api/integrations/${provider}/oauth/authorize`, { headers });
      if (res.ok) {
        const data = await res.json();
        if (data.authUrl) {
          window.location.href = data.authUrl;
          return;
        }
      }
      const errData = await res.json().catch(() => ({}));
      notify("info", errData.error || `Sign in with your workspace account to authorize ${provider === "google" ? "Google" : "Microsoft"} Calendar.`);
    } catch (err: any) {
      notify("error", "Failed to initiate OAuth: " + err.message);
    } finally {
      setLoadingIntegrations(false);
    }
  };

  const handleDisconnectProvider = async (provider: string) => {
    if (!confirm(`Are you sure you want to disconnect ${provider}?`)) return;
    try {
      const headers = await getAccessHeaders();
      await fetch("/api/integrations/calendar/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ provider }),
      });
      setActiveCalendars((prev) => prev.filter((c) => c.provider !== provider));
      if (provider === "google_calendar") {
        setGoogleCalendarOptions([]);
      }
    } catch {
      // Continue
    }
  };

  const handleLoadGoogleCalendars = async () => {
    setGoogleCalendarsLoading(true);
    try {
      const res = await crmFetch<{ calendars?: Array<{ id: string; name: string; isPrimary?: boolean }> }>(
        "/api/integrations/calendar",
        {
          method: "POST",
          body: JSON.stringify({ action: "list_calendars", provider: "google_calendar" }),
        }
      );
      if (res.ok && Array.isArray(res.data?.calendars)) {
        setGoogleCalendarOptions(res.data.calendars);
        notify("success", `Loaded ${res.data.calendars.length} Google Calendar(s).`);
      } else {
        notify("error", res.error || "Could not load Google Calendars.");
      }
    } finally {
      setGoogleCalendarsLoading(false);
    }
  };

  const handleSelectGoogleCalendar = async (externalCalendarId: string) => {
    const selected = googleCalendarOptions.find((c) => c.id === externalCalendarId);
    const calendarName = selected?.name || externalCalendarId;
    const res = await crmFetch<{ success?: boolean }>("/api/integrations/calendar", {
      method: "POST",
      body: JSON.stringify({
        action: "select_calendar",
        provider: "google_calendar",
        externalCalendarId,
        calendarName,
      }),
    });
    if (res.ok) {
      setActiveCalendars((prev) =>
        prev.map((c) => (c.provider === "google_calendar" ? { ...c, externalCalendarId, calendarName } : c))
      );
      notify("success", `Booking sync calendar set to "${calendarName}".`);
    } else {
      notify("error", res.error || "Could not switch synced Google Calendar.");
    }
  };

  const handleConnectInstagram = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const pageId = igInputPageId.trim();
    const token = igInputToken.trim();
    if (!pageId || !token) {
      notify("error", "Both Instagram Page ID and Page Access Token are required.");
      return;
    }

    setIgConnecting(true);
    try {
      const headers = await getAccessHeaders();
      const res = await fetch("/api/integrations/instagram/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          pageId,
          pageAccessToken: token,
          pageName: `Instagram Page @${pageId}`,
        }),
      });

      if (res.ok) {
        setInstagramConnected(true);
        setInstagramPageId(pageId);
        setShowIgModal(false);
        notify("success", `Instagram connected (@${pageId}).`);
      } else {
        const err = await res.json().catch(() => ({}));
        notify("error", "Failed to connect Instagram: " + (err.error || "Unknown error"));
      }
    } catch (err: any) {
      notify("error", "Error connecting Instagram: " + err.message);
    } finally {
      setIgConnecting(false);
    }
  };

  const handleDisconnectInstagram = async () => {
    if (!confirm("Are you sure you want to disconnect Instagram?")) return;
    try {
      const headers = await getAccessHeaders();
      await fetch("/api/integrations/instagram/disconnect", {
        method: "POST",
        headers,
      });
    } catch {
      // Continue
    }
    setInstagramConnected(false);
    setInstagramPageId("");
    notify("info", "Instagram disconnected.");
  };

  const handleSelectMessengerPage = async () => {
    if (!selectedMessengerPageId) {
      notify("error", "Please select a Facebook Page first.");
      return;
    }
    setMessengerSelectingPage(true);
    try {
      const headers = await getAccessHeaders();
      const res = await fetch("/api/integrations/messenger/select-page", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ pageId: selectedMessengerPageId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        setMessengerConnected(true);
        setMessengerPageId(data.pageId || selectedMessengerPageId);
        setMessengerPageName(data.pageName || `Facebook Page ${selectedMessengerPageId}`);
        setMessengerPageEngagement(data.pageEngagement || null);
        setMessengerPageChoices([]);
        setSelectedMessengerPageId("");
        setMessengerPagesEmptyNotice(false);
        setShowMessengerModal(false);
        notify("success", `Facebook Messenger connected (${data.pageName || selectedMessengerPageId}).`);
      } else {
        notify("error", data?.error?.message || data?.error || "Failed to connect selected Page.");
      }
    } catch (err: any) {
      notify("error", "Error connecting selected Messenger Page: " + err.message);
    } finally {
      setMessengerSelectingPage(false);
    }
  };

  const handleConnectMessenger = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const pageId = fbInputPageId.trim();
    const token = fbInputToken.trim();
    if (!pageId || !token) {
      notify("error", "Both Facebook Page ID and Page Access Token are required.");
      return;
    }

    setFbConnecting(true);
    try {
      const headers = await getAccessHeaders();
      const pageName = fbInputPageName.trim() || `Facebook Page ${pageId}`;
      const res = await fetch("/api/integrations/messenger/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          pageId,
          pageAccessToken: token,
          pageName,
        }),
      });

      if (res.ok) {
        setMessengerConnected(true);
        setMessengerPageId(pageId);
        setMessengerPageName(pageName);
        setShowMessengerModal(false);
        notify("success", `Facebook Messenger connected (${pageName}).`);
      } else {
        const err = await res.json().catch(() => ({}));
        notify("error", "Failed to connect Messenger: " + (err.error || "Unknown error"));
      }
    } catch (err: any) {
      notify("error", "Error connecting Messenger: " + err.message);
    } finally {
      setFbConnecting(false);
    }
  };

  const handleDisconnectMessenger = async () => {
    if (!confirm("Are you sure you want to disconnect Facebook Messenger?")) return;
    try {
      const headers = await getAccessHeaders();
      await fetch("/api/integrations/messenger/disconnect", {
        method: "POST",
        headers,
      });
    } catch {
      // Continue
    }
    setMessengerConnected(false);
    setMessengerPageId("");
    setMessengerPageName("");
    notify("info", "Facebook Messenger disconnected.");
  };

  const refreshCatalogStatus = async () => {
    const headers = await getAccessHeaders();
    const res = await fetch("/api/integrations/catalog", { headers });
    if (res.ok) {
      const catData = await res.json();
      setCatalogConnected(Boolean(catData?.connected));
      setCatalogList(Array.isArray(catData?.catalogs) ? catData.catalogs : []);
      setCatalogProductCount(Number(catData?.activeProductCount || 0));
      setCatalogPreviewProducts(Array.isArray(catData?.recentProducts) ? catData.recentProducts : []);
    }
  };

  const handleConnectCatalogToken = async (e?: React.FormEvent, discoverOnly = false) => {
    if (e) e.preventDefault();
    const token = catalogInputToken.trim();
    if (!discoverOnly && token.length < 16) {
      notify("error", "Enter a valid Meta access token with catalog_management permission.");
      return;
    }

    setCatalogBusy(true);
    try {
      const headers = await getAccessHeaders();
      const cleanCatalogId = catalogInputId.trim();
      const bodyPayload = discoverOnly
        ? { discoverOnly: true, ...(cleanCatalogId ? { catalogId: cleanCatalogId } : {}) }
        : { accessToken: token, ...(cleanCatalogId ? { catalogId: cleanCatalogId } : {}) };
      const res = await fetch("/api/integrations/catalog/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        setCatalogConnected(true);
        setCatalogInputToken("");
        setCatalogInputId("");
        await refreshCatalogStatus();
        notify("success", `Discovered ${data.discoveredCount || 0} Meta Product Catalog(s).`);
      } else {
        notify("error", data?.error || "Failed to connect Meta Product Catalog.");
      }
    } catch (err: any) {
      notify("error", "Catalog connection failed: " + err.message);
    } finally {
      setCatalogBusy(false);
    }
  };

  const handleToggleCatalogSelection = async (catalog: any) => {
    setCatalogSyncing(true);
    try {
      const headers = await getAccessHeaders();
      const nextSelected = !catalog.isSelected;
      const res = await fetch("/api/integrations/catalog/select", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          catalogId: catalog.id,
          isSelected: nextSelected,
          syncEnabled: nextSelected,
          triggerInitialSync: nextSelected,
        }),
      });
      const data = await res.json().catch(() => ({}));
      await refreshCatalogStatus();
      if (res.ok && data?.success) {
        const synced = data?.syncSummary?.importedProducts;
        notify(
          "success",
          nextSelected
            ? `Catalog "${catalog.name}" selected${typeof synced === "number" ? ` (${synced} products synced)` : ""}.`
            : `Catalog "${catalog.name}" deselected.`
        );
      } else {
        notify("error", data?.error || "Failed to update catalog selection.");
      }
    } catch (err: any) {
      notify("error", "Catalog selection failed: " + err.message);
    } finally {
      setCatalogSyncing(false);
    }
  };

  const handleSyncCatalogNow = async (catalogId?: string) => {
    setCatalogSyncing(true);
    try {
      const headers = await getAccessHeaders();
      const res = await fetch("/api/integrations/catalog/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(catalogId ? { catalogId } : {}),
      });
      const data = await res.json().catch(() => ({}));
      await refreshCatalogStatus();
      if (res.ok && data?.success) {
        notify("success", `Synchronized ${data.importedProducts || 0} active product(s).`);
      } else {
        notify("error", data?.errors?.[0] || data?.error || "Catalog sync encountered an error.");
      }
    } catch (err: any) {
      notify("error", "Failed to sync catalog: " + err.message);
    } finally {
      setCatalogSyncing(false);
    }
  };

  const handleDisconnectCatalog = async () => {
    if (!confirm("Disconnect Meta Product Catalog access? Synced read-only sync schedules will be disabled.")) return;
    setCatalogBusy(true);
    try {
      const headers = await getAccessHeaders();
      await fetch("/api/integrations/catalog/disconnect", { method: "POST", headers });
      setCatalogConnected(false);
      await refreshCatalogStatus();
      notify("info", "Meta Product Catalog disconnected.");
    } catch {
      notify("error", "Could not disconnect Meta Product Catalog.");
    } finally {
      setCatalogBusy(false);
    }
  };

  const logout = useAuthStore((s) => s.logout);
  const router = useRouter();

  const handleLogout = () => {
    logout();
    router.push("/");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);

    const parsedOrigins = allowedOriginsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await crmFetch<{ success: boolean }>("/api/settings/profile", {
      method: "PUT",
      body: JSON.stringify({
        name: name.trim(),
        businessName: businessName.trim(),
        businessType,
        ...(industryId ? { industryId } : {}),
        ...(customIndustryId !== undefined ? { customIndustryId } : {}),
        googleReviewUrl: googleReviewUrl.trim(),
        allowedWidgetOrigins: parsedOrigins,
        staleLeadDays,
      }),
    });

    if (!res.ok) {
      setSaving(false);
      notify("error", res.error || "Unable to persist workspace settings.");
      return;
    }

    if (user) {
      useAuthStore.setState({
        user: {
          ...user,
          name: name.trim(),
          businessName: businessName.trim(),
          businessType,
        },
      });
    }

    setSaving(false);
    setSaved(true);
    notify("success", "Workspace settings saved.");

    setTimeout(() => {
      setSaved(false);
    }, 3000);
  };

  const handleReopenChecklist = async () => {
    setReopeningChecklist(true);
    try {
      const res = await crmFetch<{ success?: boolean }>("/api/onboarding/checklist", {
        method: "PATCH",
        body: JSON.stringify({ action: "reopen_checklist" }),
      });
      if (!res.ok) {
        notify("error", res.error || "Could not reopen setup checklist.");
        return;
      }
      notify("success", "Smart setup checklist restored on your Dashboard Overview.");
    } finally {
      setReopeningChecklist(false);
    }
  };

  const handleExportData = async () => {
    setIsExporting(true);
    try {
      let data: Record<string, any>;
      if (!user) {
        data = {
          mode: "preview",
          exportedAt: new Date().toISOString(),
          profile: { name: name || "Partner", businessName: businessName || "My Business", businessType },
          note: "Sign in with your account to export full authenticated organization records.",
        };
      } else {
        const res = await crmFetch<Record<string, any>>("/api/gdpr/export", { cache: "no-store" });
        if (!res.ok || !res.data) throw new Error(res.error || "Export failed");
        data = res.data;
      }

      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `starx-flow-gdpr-export-${(user?.id || "preview").slice(0, 8)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      notify("success", user ? "GDPR data export downloaded." : "Preview snapshot downloaded.");
    } catch (err: any) {
      notify("error", "Failed to export data: " + err.message);
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteData = async () => {
    if (!user) {
      setDeleteConfirmOpen(false);
      notify("info", "Preview mode active. Sign in as the organization owner to permanently erase tenant records.");
      return;
    }
    setIsDeleting(true);
    try {
      const res = await crmFetch<{ success?: boolean }>("/api/gdpr/delete", {
        method: "POST",
        body: JSON.stringify({ confirmErasure: true, scope: "account" }),
      });
      if (!res.ok) throw new Error(res.error || "Deletion request failed");

      notify("success", "All tenant data and personal records have been permanently erased under GDPR Article 17.");
      await logout();
      router.push("/");
    } catch (err: any) {
      notify("error", "Failed to complete erasure: " + err.message);
      setIsDeleting(false);
    }
  };

  const loadIntakeData = async () => {
    const [tplRes, reqRes] = await Promise.all([
      crmFetch<{ templates?: any[] }>("/api/intake/templates", { cache: "no-store" }),
      crmFetch<{ requests?: any[] }>("/api/intake/requests", { cache: "no-store" }),
    ]);
    if (tplRes.ok && Array.isArray(tplRes.data?.templates)) {
      setIntakeTemplates(tplRes.data.templates);
      if (!intakeTemplateId && tplRes.data.templates[0]?.id) {
        setIntakeTemplateId(tplRes.data.templates[0].id);
      }
    }
    if (reqRes.ok && Array.isArray(reqRes.data?.requests)) {
      setIntakeRequests(reqRes.data.requests);
    }
  };

  useEffect(() => {
    if (user?.id) void loadIntakeData();
  }, [user?.id]);

  const handleCreateDefaultIntakeTemplate = async () => {
    const title = newIntakeTitle.trim() || (newIntakeCategory === "health_intake" ? "Client Health Intake" : "Service Liability Waiver");
    const res = await crmFetch<{ template?: any }>("/api/intake/templates", {
      method: "POST",
      body: JSON.stringify({
        title,
        category: newIntakeCategory,
        requiresSignature: true,
        containsHealthData: newIntakeCategory === "health_intake",
        retentionDays: 365,
        fields:
          newIntakeCategory === "health_intake"
            ? [
                { key: "allergies", label: "Known allergies or sensitivities (synthetic in tests)", type: "textarea", required: false, sensitiveHealth: true },
                { key: "emergency_contact", label: "Emergency contact name", type: "text", required: true },
              ]
            : [
                { key: "service_readiness", label: "I confirm I have read the pre-visit instructions", type: "boolean", required: true },
              ],
        consentText: "I confirm the provided information is accurate and consent to encrypted storage for service delivery.",
      }),
    });
    if (res.ok && res.data?.template) {
      const createdTpl = res.data.template;
      setNewIntakeTitle("");
      setIntakeTemplates((prev) => [createdTpl, ...prev.filter((t) => t.id !== createdTpl.id)]);
      setIntakeTemplateId(createdTpl.id);
      notify("success", `Published ${createdTpl.title} v${createdTpl.version}.`);
      await loadIntakeData();
    } else {
      notify("error", res.error || "Failed to publish intake template.");
    }
  };

  const handleIssueIntakeLink = async () => {
    if (!intakeTemplateId || !intakeCustomerName.trim()) return;
    const res = await crmFetch<{ intakePath?: string }>("/api/intake/requests", {
      method: "POST",
      body: JSON.stringify({
        templateId: intakeTemplateId,
        customerName: intakeCustomerName.trim(),
      }),
    });
    if (res.ok && res.data?.intakePath) {
      const fullUrl = typeof window !== "undefined" ? `${window.location.origin}${res.data.intakePath}` : res.data.intakePath;
      setIssuedIntakeLink(fullUrl);
      setIntakeCustomerName("");
      notify("success", "Intake form link generated.");
      await loadIntakeData();
    } else {
      notify("error", res.error || "Could not issue intake link.");
    }
  };

  const googleCalendarConn = activeCalendars.find((c) => c.provider === "google_calendar");
  const hasGoogleCalendar = Boolean(googleCalendarConn);
  const hasMicrosoftCalendar = activeCalendars.some((c) => c.provider === "microsoft_calendar");

  return (
    <div className="max-w-5xl space-y-6 select-none">
      <div>
        <h2 className={CONSOLE_HEADING}>Workspace settings</h2>
        <p className="text-xs text-ink-muted mt-1">
          Configure business details, connected channels, billing plans, and privacy controls.
        </p>
      </div>

      {actionNotice && (
        <div
          role="status"
          className={cn(
            "rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 border",
            actionNotice.type === "success" && "bg-selected/10 border-selected/25 text-selected",
            actionNotice.type === "error" && "bg-state-error/10 border-state-error/25 text-state-error-ink",
            actionNotice.type === "info" && "bg-amber-400/10 border-amber-400/25 text-amber-300"
          )}
        >
          <span>{actionNotice.message}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-current opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
        <div className="md:col-span-2 space-y-5">
          {/* Business Profile */}
          <form onSubmit={handleSave} className={cn(CONSOLE_PANEL, "space-y-4")}>
            <div className="flex items-center gap-2 pb-3 border-b border-divider">
              <User className="w-4 h-4 text-ink-secondary" />
              <h3 className={CONSOLE_SECTION_TITLE}>Business profile</h3>
            </div>

            <div className="space-y-4 select-text">
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">Account email</label>
                <div className="flex items-center rounded-lg bg-surface border border-divider px-3.5 py-2.5 text-ink-muted cursor-not-allowed">
                  <Mail className="w-4 h-4 mr-2.5 flex-shrink-0" />
                  <span className="text-xs font-mono">{user?.email || "Not signed in"}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">Owner or contact name</label>
                  <div className={cn(CONSOLE_INPUT, "flex items-center px-3")}>
                    <User className="w-4 h-4 text-ink-muted mr-2 flex-shrink-0" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="bg-transparent border-none text-base md:text-xs text-ink outline-none py-2.5 w-full placeholder-ink-muted"
                      placeholder="e.g. Sarah Jenkins"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">Business name</label>
                  <div className={cn(CONSOLE_INPUT, "flex items-center px-3")}>
                    <Building className="w-4 h-4 text-ink-muted mr-2 flex-shrink-0" />
                    <input
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      className="bg-transparent border-none text-base md:text-xs text-ink outline-none py-2.5 w-full placeholder-ink-muted"
                      placeholder="e.g. Zenith Hair Lounge"
                      required
                    />
                  </div>
                </div>
              </div>

              <div>
                <IndustrySelector
                  id="settings-business-category"
                  name="businessType"
                  label="Business category / industry"
                  value={businessType}
                  selectedIndustryId={industryId}
                  mode="workspace"
                  variant="console"
                  onChange={(sel) => {
                    setBusinessType(sel.value);
                    setIndustryId(sel.industryId);
                    setCustomIndustryId(sel.customIndustry?.id || null);
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">Google Review URL</label>
                  <input
                    type="url"
                    value={googleReviewUrl}
                    onChange={(e) => setGoogleReviewUrl(e.target.value)}
                    placeholder="https://g.page/r/your-business/review"
                    className={cn(CONSOLE_INPUT, "w-full text-base md:text-xs px-3 py-2.5")}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">Widget Allowed Domains</label>
                  <input
                    type="text"
                    value={allowedOriginsText}
                    onChange={(e) => setAllowedOriginsText(e.target.value)}
                    placeholder="example.com, app.example.com"
                    className={cn(CONSOLE_INPUT, "w-full text-base md:text-xs px-3 py-2.5 font-mono")}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="settings-stale-lead-days" className="block text-xs font-medium text-ink-secondary mb-1.5">
                  CRM Stale Lead Threshold
                </label>
                <select
                  id="settings-stale-lead-days"
                  value={staleLeadDays}
                  onChange={(e) => setStaleLeadDays(Number(e.target.value))}
                  className={cn(CONSOLE_INPUT, "w-full sm:w-64 text-xs px-3 py-2.5 cursor-pointer")}
                >
                  {[3, 5, 7, 14, 30].map((days) => (
                    <option key={days} value={days} className="bg-canvas-alt text-ink">
                      {days} days without meaningful contact{days === 7 ? " (Default)" : ""}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-ink-muted mt-1">
                  Used by CRM saved filters and stale lead badges. Snoozed, closed, and opted-out contacts are never flagged stale.
                </p>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={saving}
                className={cn(
                  saved ? CONSOLE_BTN_SECONDARY : CONSOLE_BTN_PRIMARY,
                  "w-full py-2.5",
                  saved && "border-selected/30 text-selected"
                )}
              >
                {saving ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : saved ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Building className="w-3.5 h-3.5" />
                )}
                <span>{saving ? "Updating profile..." : saved ? "Changes saved" : "Save changes"}</span>
              </button>
            </div>
          </form>

          {/* Setup Checklist & Guided Onboarding */}
          <div className={cn(CONSOLE_PANEL, "flex flex-col sm:flex-row sm:items-center justify-between gap-4")}>
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-raised border border-divider flex items-center justify-center text-ink-secondary shrink-0">
                <ListChecks className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className={CONSOLE_SECTION_TITLE}>Smart setup checklist</h3>
                <p className="text-xs text-ink-secondary mt-1">
                  Restore the workspace readiness checklist on your Overview or launch the step-by-step setup wizard anytime.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleReopenChecklist}
                disabled={reopeningChecklist}
                className={CONSOLE_BTN_SECONDARY}
              >
                <RefreshCw className={cn("w-3.5 h-3.5", reopeningChecklist && "animate-spin")} />
                <span>{reopeningChecklist ? "Restoring..." : "Reopen setup checklist"}</span>
              </button>
              <button
                type="button"
                onClick={() => router.push("/setup/account?reopen=1")}
                className={CONSOLE_BTN_PRIMARY}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Setup wizard</span>
              </button>
            </div>
          </div>

          {/* External Integrations */}
          <div className={cn(CONSOLE_PANEL, "space-y-4")}>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-divider">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-ink-secondary" />
                <h3 className={CONSOLE_SECTION_TITLE}>External integrations & channels</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void refreshIntegrationHealth(true)}
                  disabled={healthChecking}
                  className={cn(CONSOLE_BTN_SECONDARY, "py-1 px-2.5 text-[11px]")}
                >
                  <RefreshCw className={cn("w-3 h-3", healthChecking && "animate-spin")} />
                  <span>{healthChecking ? "Verifying..." : "Verify connections"}</span>
                </button>
                <span className={CONSOLE_BADGE_MUTED}>AES-256-GCM</span>
              </div>
            </div>

            <p className="text-xs text-ink-secondary leading-relaxed">
              Connect your external calendars, verified email domain, and Meta Instagram account. All credentials are encrypted at rest.
            </p>

            <div className="space-y-2.5">
              {/* Google Calendar */}
              <div className={cn(CONSOLE_SUBCARD, "p-3.5 space-y-3")}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-raised border border-divider flex items-center justify-center text-ink-secondary shrink-0">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-xs font-medium text-ink">Google Calendar</h4>
                        <IntegrationHealthStatusBadge
                          status={
                            healthByKey.google_calendar?.status ||
                            (hasGoogleCalendar ? "verified" : "disconnected")
                          }
                          label={
                            healthByKey.google_calendar?.badgeLabel ||
                            (hasGoogleCalendar ? "Connected" : "Disconnected")
                          }
                          title={healthByKey.google_calendar?.detail}
                        />
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5 truncate">
                        {googleCalendarConn
                          ? `${googleCalendarConn.accountIdentifier || "Google account"} • Synced: ${googleCalendarConn.calendarName || "Primary"}`
                          : "Two-way event sync and busy slot reservation"}
                      </p>
                    </div>
                  </div>
                  {hasGoogleCalendar ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleLoadGoogleCalendars}
                        disabled={googleCalendarsLoading}
                        className={CONSOLE_BTN_SECONDARY}
                      >
                        <RefreshCw className={cn("w-3.5 h-3.5", googleCalendarsLoading && "animate-spin")} />
                        <span>{googleCalendarsLoading ? "Loading..." : "Switch calendar"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDisconnectProvider("google_calendar")}
                        className={CONSOLE_BTN_DANGER}
                      >
                        <Unlink className="w-3.5 h-3.5" />
                        <span>Disconnect</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleConnectProvider("google")}
                      disabled={loadingIntegrations}
                      className={cn(CONSOLE_BTN_SECONDARY, "shrink-0")}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Connect Google</span>
                    </button>
                  )}
                </div>

                {hasGoogleCalendar && googleCalendarOptions.length > 0 && (
                  <div className="pt-2 border-t border-divider flex flex-col sm:flex-row sm:items-center gap-2">
                    <label htmlFor="google-cal-select" className="text-[11px] text-ink-secondary shrink-0">
                      Target Google Calendar:
                    </label>
                    <select
                      id="google-cal-select"
                      value={googleCalendarConn?.externalCalendarId || googleCalendarOptions[0]?.id || ""}
                      onChange={(e) => void handleSelectGoogleCalendar(e.target.value)}
                      className={cn(CONSOLE_INPUT, "text-xs px-2.5 py-1.5 w-full sm:max-w-xs cursor-pointer")}
                    >
                      {googleCalendarOptions.map((cal) => (
                        <option key={cal.id} value={cal.id} className="bg-canvas-alt text-ink">
                          {cal.name}{cal.isPrimary ? " (Primary)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Microsoft Outlook Calendar */}
              <div className={cn(CONSOLE_SUBCARD, "flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5")}>
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-raised border border-divider flex items-center justify-center text-ink-secondary shrink-0">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-xs font-medium text-ink">Microsoft Outlook Calendar</h4>
                      <IntegrationHealthStatusBadge
                        status={
                          healthByKey.microsoft_outlook?.status ||
                          (hasMicrosoftCalendar ? "verified" : "disconnected")
                        }
                        label={
                          healthByKey.microsoft_outlook?.badgeLabel ||
                          (hasMicrosoftCalendar ? "Connected" : "Disconnected")
                        }
                        title={healthByKey.microsoft_outlook?.detail}
                      />
                    </div>
                    <p className="text-xs text-ink-muted mt-0.5 truncate">
                      Microsoft Graph calendar sync and booking lock
                    </p>
                  </div>
                </div>
                {hasMicrosoftCalendar ? (
                  <button
                    type="button"
                    onClick={() => handleDisconnectProvider("microsoft_calendar")}
                    className={cn(CONSOLE_BTN_DANGER, "shrink-0")}
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    <span>Disconnect</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleConnectProvider("microsoft")}
                    disabled={loadingIntegrations}
                    className={cn(CONSOLE_BTN_SECONDARY, "shrink-0")}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Connect Outlook</span>
                  </button>
                )}
              </div>

              {/* Business Email Channel */}
              <div className={cn(CONSOLE_SUBCARD, "flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5")}>
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-raised border border-divider flex items-center justify-center text-action-hover shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-xs font-medium text-ink">Business Email Channel</h4>
                      <IntegrationHealthStatusBadge
                        status={healthByKey.business_email?.status || "configured_unverified"}
                        label={healthByKey.business_email?.badgeLabel || "Checking"}
                        title={healthByKey.business_email?.detail}
                      />
                    </div>
                    <p className="text-xs text-ink-muted mt-0.5 truncate" title={healthByKey.business_email?.detail}>
                      {healthByKey.business_email?.detail ||
                        "Managed workspace email channel for inbound and outbound customer threads."}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-ink-secondary bg-raised px-2.5 py-1 rounded-md border border-divider shrink-0">
                  {healthByKey.business_email?.summary || "Managed workspace inbox"}
                </span>
              </div>

              {/* Instagram Messaging */}
              <div className={cn(CONSOLE_SUBCARD, "flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5")}>
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-raised border border-divider flex items-center justify-center text-ink-secondary shrink-0">
                    <Instagram className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-xs font-medium text-ink">Instagram Direct Messaging</h4>
                      <IntegrationHealthStatusBadge
                        status={
                          healthByKey.instagram_messaging?.status ||
                          (instagramConnected ? "configured_unverified" : "pending_external_approval")
                        }
                        label={
                          healthByKey.instagram_messaging?.badgeLabel ||
                          (instagramConnected ? "Connected" : "Awaiting Meta approval")
                        }
                        title={healthByKey.instagram_messaging?.detail}
                      />
                    </div>
                    <p className="text-xs text-ink-muted mt-0.5 truncate">
                      {instagramConnected
                        ? `Meta Page @${instagramPageId} — 24h messaging window active`
                        : "Meta Graph API, HMAC signature verification, and 24h window monitor"}
                    </p>
                  </div>
                </div>
                {instagramConnected ? (
                  <button
                    type="button"
                    onClick={handleDisconnectInstagram}
                    className={cn(CONSOLE_BTN_DANGER, "shrink-0")}
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    <span>Disconnect</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowIgModal(true)}
                    className={cn(CONSOLE_BTN_SECONDARY, "shrink-0")}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Connect Instagram</span>
                  </button>
                )}
              </div>

              {/* WhatsApp Business Cloud API */}
              <div className={cn(CONSOLE_SUBCARD, "flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5")}>
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-raised border border-divider flex items-center justify-center text-ink-secondary shrink-0">
                    <MessageCircle className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-xs font-medium text-ink">WhatsApp Business Cloud API</h4>
                      <IntegrationHealthStatusBadge
                        status={
                          healthByKey.whatsapp_cloud?.status ||
                          (whatsappConnected ? "configured_unverified" : "pending_external_approval")
                        }
                        label={
                          healthByKey.whatsapp_cloud?.badgeLabel ||
                          (whatsappConnected ? "Connected" : "Awaiting Meta approval")
                        }
                        title={healthByKey.whatsapp_cloud?.detail}
                      />
                    </div>
                    <p className="text-xs text-ink-muted mt-0.5 truncate">
                      {whatsappConnected
                        ? `${whatsappLabel} — official Cloud API webhooks & template messaging active`
                        : "Connect or manage your official Meta WhatsApp Business phone number and templates"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => router.push("/setup/whatsapp")}
                  className={cn(CONSOLE_BTN_SECONDARY, "shrink-0")}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{whatsappConnected ? "Manage WhatsApp" : "Setup WhatsApp"}</span>
                </button>
              </div>

              {/* Facebook Messenger API */}
              <div className={cn(CONSOLE_SUBCARD, "flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5")}>
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-raised border border-divider flex items-center justify-center text-ink-secondary shrink-0">
                    <MessageSquare className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-xs font-medium text-ink">Facebook Messenger</h4>
                      <IntegrationHealthStatusBadge
                        status={
                          healthByKey.facebook_messenger?.status ||
                          (messengerConnected ? "configured_unverified" : "pending_external_approval")
                        }
                        label={
                          healthByKey.facebook_messenger?.badgeLabel ||
                          (messengerConnected ? "Connected" : "Awaiting Meta approval")
                        }
                        title={healthByKey.facebook_messenger?.detail}
                      />
                    </div>
                    <p className="text-xs text-ink-muted mt-0.5 truncate">
                      {messengerConnected
                        ? `${messengerPageName || `Page ${messengerPageId}`}${
                            messengerPageEngagement?.followersCount != null
                              ? ` (${messengerPageEngagement.followersCount.toLocaleString()} followers)`
                              : messengerPageEngagement?.fanCount != null
                                ? ` (${messengerPageEngagement.fanCount.toLocaleString()} fans)`
                                : ""
                          } — 24h messaging & delivery receipts active`
                        : "Official Meta Page Messaging API, HMAC verification, and inbox sync"}
                    </p>
                  </div>
                </div>
                {messengerConnected ? (
                  <button
                    type="button"
                    onClick={handleDisconnectMessenger}
                    className={cn(CONSOLE_BTN_DANGER, "shrink-0")}
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    <span>Disconnect</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowMessengerModal(true)}
                    className={cn(CONSOLE_BTN_SECONDARY, "shrink-0")}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Connect Messenger</span>
                  </button>
                )}
              </div>

              {/* Meta Product Catalog */}
              {(() => {
                const selectedCatalogs = catalogList.filter((c) => c.isSelected);
                const erroredCatalog = selectedCatalogs.find((c) => c.syncStatus === "error" || c.lastSyncError);
                const lastSynced = selectedCatalogs
                  .map((c) => c.lastSyncedAt)
                  .filter(Boolean)
                  .sort()
                  .pop();
                return (
                  <div className={cn(CONSOLE_SUBCARD, "flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5")}>
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-raised border border-divider flex items-center justify-center text-ink-secondary shrink-0">
                        <Layers className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-xs font-medium text-ink">Meta Product Catalog</h4>
                          <span
                            className={
                              erroredCatalog
                                ? "text-[10px] font-medium px-2 py-0.5 rounded-full bg-red-500/10 text-red-300 border border-red-500/20"
                                : catalogConnected && selectedCatalogs.length > 0
                                  ? CONSOLE_BADGE_LIVE
                                  : CONSOLE_BADGE_MUTED
                            }
                          >
                            {erroredCatalog
                              ? "Sync Error"
                              : catalogConnected && selectedCatalogs.length > 0
                                ? `Synced · ${catalogProductCount} products`
                                : catalogConnected
                                  ? `${catalogList.length} discovered`
                                  : "Ready"}
                          </span>
                        </div>
                        <p className="text-xs text-ink-muted mt-0.5 truncate">
                          {erroredCatalog
                            ? `Sync error on ${erroredCatalog.name}: ${erroredCatalog.lastSyncError}`
                            : selectedCatalogs.length > 0
                              ? `${selectedCatalogs.map((c) => c.name).join(", ")}${lastSynced ? ` · Last synced ${new Date(lastSynced).toLocaleString()}` : ""}`
                              : "Read-only Commerce Catalog sync for verified AI product Q&A, pricing, and links"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {catalogConnected && selectedCatalogs.length > 0 && (
                        <button
                          type="button"
                          disabled={catalogSyncing}
                          onClick={() => handleSyncCatalogNow()}
                          className={cn(CONSOLE_BTN_SECONDARY, "shrink-0")}
                        >
                          <RefreshCw className={cn("w-3.5 h-3.5", catalogSyncing && "animate-spin")} />
                          <span>{catalogSyncing ? "Syncing..." : "Sync Now"}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowCatalogModal(true)}
                        className={cn(CONSOLE_BTN_SECONDARY, "shrink-0")}
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{catalogConnected ? "Manage Catalogs" : "Connect Catalog"}</span>
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Subscription Plan & Commercial Limits */}
          {(() => {
            const activePlanId = usagePlan || user?.plan || "free";
            const activePlan = getPlanById(activePlanId);
            const activeCycle: BillingCycle = subscription?.billingCycle === "annual" ? "annual" : "monthly";
            const hasActiveCreemSub = Boolean(
              subscription?.billingProvider === "creem" &&
              subscription?.providerSubscriptionId &&
              ["active", "trialing", "paused", "past_due", "unpaid", "incomplete"].includes(subscription.status),
            );
            const needsPayment = ["past_due", "unpaid", "incomplete"].includes(subscription?.status || "");
            const trialEnd = subscription?.status === "trialing" ? subscription.trialEnd : workspaceTrialEnd;
            const trialStatus = trialEnd && Date.parse(trialEnd) <= Date.now()
              ? "Trial ended"
              : trialEnd ? `Trial ends ${new Date(trialEnd).toLocaleDateString()}` : null;
            const canChangePlan = !subscription?.cancelAtPeriodEnd && ["active", "trialing"].includes(subscription?.status || "");
            return (
          <div className={cn(CONSOLE_PANEL, "space-y-4")}>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-divider">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-ink-secondary" />
                <h3 className={CONSOLE_SECTION_TITLE}>Subscription plan & limits</h3>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg bg-surface border border-divider p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setBillingCycle("monthly")}
                    className={cn(
                      "px-2.5 py-1 rounded-md transition-colors cursor-pointer",
                      billingCycle === "monthly" ? "bg-raised text-ink font-medium" : "text-ink-muted",
                    )}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle("annual")}
                    className={cn(
                      "px-2.5 py-1 rounded-md transition-colors cursor-pointer",
                      billingCycle === "annual" ? "bg-raised text-action-hover font-medium" : "text-ink-muted",
                    )}
                  >
                    Annual (2 mo free)
                  </button>
                </div>
                <span className={CONSOLE_BADGE_LIVE}>
                  {subscription?.cancelAtPeriodEnd
                    ? "Cancels at period end"
                    : needsPayment ? "Payment needs attention"
                    : (!subscription || ["trial", "trialing"].includes(subscription.status)) && trialStatus
                      ? trialStatus
                      : subscription?.status || "7-day trial"}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className={cn(CONSOLE_SUBCARD, "p-3.5")}>
                <span className="text-xs text-ink-muted">Current tier</span>
                <div className="text-sm font-semibold text-ink mt-1 flex flex-wrap items-center gap-2 tabular-nums">
                  <span>
                    {activePlan.name} Plan
                    {activePlan.id === "single_platform" && subscription?.selectedPlatform
                      ? ` · ${PLATFORM_CHANNEL_LABELS[subscription.selectedPlatform] || subscription.selectedPlatform}`
                      : ""}
                  </span>
                  <span className="text-xs text-ink-secondary font-normal">
                    {activePlan.id === "trial" || activePlan.id === "free"
                      ? "($0 / 7-day trial)"
                      : activeCycle === "annual"
                        ? `($${activePlan.annualPrice}/yr)`
                        : `($${activePlan.price}/mo)`}
                  </span>
                </div>
                <p className="text-xs text-ink-muted mt-1">
                  Flat subscription billing processed via Creem Merchant of Record with zero booking commissions.
                </p>
              </div>

              <div className={cn(CONSOLE_SUBCARD, "p-3.5")}>
                <span className="text-xs text-ink-muted">Plan inclusions</span>
                <ul className="text-xs text-ink-secondary mt-1.5 space-y-1.5">
                  <li className="flex items-center gap-1.5 tabular-nums">
                    <CheckCircle2 className="w-3.5 h-3.5 text-action-hover shrink-0" />
                    <span>{activePlan.limits.ai_conversations.toLocaleString()} AI conversations / month</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-action-hover shrink-0" />
                    <span>Two-way Google & Outlook calendar sync</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-action-hover shrink-0" />
                    <span>PostgreSQL exclusion lock concurrency protection</span>
                  </li>
                </ul>
              </div>
            </div>

            {Object.keys(usageMetrics).length > 0 && (
              <div className={cn(CONSOLE_SUBCARD, "p-3.5 space-y-2.5 tabular-nums")}>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-secondary font-medium">Live monthly usage</span>
                  <span className="text-[11px] text-ink-muted">Database-enforced quotas</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {[
                    ["ai_requests", "AI turns"],
                    ["whatsapp_messages", "WhatsApp"],
                    ["web_chat_messages", "Web chat"],
                    ["instagram_messages", "Instagram"],
                    ["email_messages", "Email"],
                    ["workflow_executions", "Workflow runs"],
                  ].map(([key, label]) => {
                    const m = usageMetrics[key];
                    if (!m) return null;
                    const unlimited = m.limit === -1;
                    return (
                      <div key={key} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-ink-secondary">{label}</span>
                          <span className="font-mono text-ink">
                            {m.currentUsage}/{unlimited ? "∞" : m.limit}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-canvas-alt overflow-hidden">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all",
                              m.percentUsed >= 85 ? "bg-amber-400" : "bg-action-hover"
                            )}
                            style={{ width: `${unlimited ? 10 : Math.min(100, m.percentUsed)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <PermissionGate
              allowed={isBillingAdmin}
              reason="Only workspace owners can manage billing"
            >
              <div className={cn("space-y-3 pt-3 border-t", CONSOLE_DIVIDER)}>
                {(activePlan.id === "single_platform" || showSinglePlatformPicker) && (
                  <div className={cn(CONSOLE_SUBCARD, "p-3.5 space-y-2.5")}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-semibold text-ink">Single Platform Channel Selection ($19/mo · $190/yr)</span>
                        <p className="text-[11px] text-ink-muted mt-0.5">
                          Web Chat and Email are available now. WhatsApp, Instagram, and Messenger await Meta approval and are disabled until approved.
                        </p>
                      </div>
                      {activePlan.id !== "single_platform" && (
                        <button
                          type="button"
                          onClick={() => setShowSinglePlatformPicker(false)}
                          className="text-[11px] text-ink-muted hover:text-ink underline cursor-pointer"
                        >
                          Hide channel selector
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Single Platform channel selection">
                      {PLATFORM_CHANNELS.map((ch) => {
                        const info = SINGLE_PLATFORM_CHANNEL_AVAILABILITY[ch];
                        const active = selectedSinglePlatform === ch;
                        return (
                          <button
                            key={ch}
                            type="button"
                            disabled={!isBillingAdmin || !info.available}
                            title={info.detail}
                            onClick={() => {
                              if (!info.available) return;
                              setSelectedSinglePlatform(ch);
                              if (typeof window !== "undefined") {
                                window.localStorage.setItem("starx_selected_single_platform", ch);
                              }
                            }}
                            className={cn(
                              "px-2.5 py-1.5 rounded-lg text-xs border transition-colors",
                              !info.available
                                ? "border-divider/50 bg-surface/50 text-ink-muted opacity-65 cursor-not-allowed"
                                : active
                                  ? "border-action-hover bg-raised text-action-hover font-semibold cursor-pointer"
                                  : "border-divider bg-surface text-ink-secondary hover:text-ink cursor-pointer",
                            )}
                          >
                            <span>{info.label}</span>
                            <span className="ml-1.5 text-[10px] opacity-80">
                              {info.available ? "· Available" : "· Awaiting Meta approval"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {(["single_platform", "starter", "growth", "pro"] as const).map((tierId) => {
                    const meta = getSettingsPlanActionMeta({
                      activePlanId: activePlan.id,
                      activeCycle,
                      activeSelectedPlatform: subscription?.selectedPlatform,
                      targetTierId: tierId,
                      targetCycle: billingCycle,
                      targetSinglePlatform: selectedSinglePlatform,
                      hasActiveCreemSub,
                    });
                    const isSingleTier = tierId === "single_platform";
                    const targetChannel = isSingleTier ? selectedSinglePlatform : undefined;
                    const needsChannelPrompt =
                      isSingleTier && activePlan.id !== "single_platform" && !showSinglePlatformPicker;
                    return (
                      <GlassButton
                        key={tierId}
                        variant={tierId === "growth" && !meta.isCurrent ? "primary" : "secondary"}
                        size="sm"
                        onClick={() => {
                          if (needsChannelPrompt) {
                            setShowSinglePlatformPicker(true);
                            return;
                          }
                          if (hasActiveCreemSub) {
                            void handleSubscriptionMutation(meta.action, {
                              planId: tierId,
                              selectedPlatform: targetChannel,
                            });
                          } else {
                            void handleCheckout(tierId, targetChannel);
                          }
                        }}
                        isLoading={
                          checkoutLoading === tierId || subscriptionActionLoading === `${meta.action}:${tierId}`
                        }
                        loadingText="Processing..."
                        disabled={
                          !isBillingAdmin ||
                          checkoutLoading !== null ||
                          subscriptionActionLoading !== null ||
                          meta.isCurrent ||
                          (hasActiveCreemSub && !canChangePlan)
                        }
                      >
                        {needsChannelPrompt
                          ? `${meta.action === "downgrade" ? "Downgrade to" : "Choose"} Single Platform ($${billingCycle === "annual" ? "190/yr" : "19/mo"})`
                          : meta.label}
                      </GlassButton>
                    );
                  })}
                  {hasActiveCreemSub && !subscription?.cancelAtPeriodEnd && (
                    <GlassButton
                      variant="ghost"
                      size="sm"
                      onClick={() => handleSubscriptionMutation("cancel", { cancelMode: "scheduled" })}
                      isLoading={subscriptionActionLoading === "cancel"}
                      loadingText="Cancelling..."
                      disabled={!isBillingAdmin || subscriptionActionLoading !== null}
                    >
                      Cancel at period end
                    </GlassButton>
                  )}
                  {hasActiveCreemSub && (subscription?.status === "paused" || subscription?.cancelAtPeriodEnd) && (
                    <GlassButton
                      variant="secondary"
                      size="sm"
                      onClick={() => handleSubscriptionMutation("resume")}
                      isLoading={subscriptionActionLoading === "resume"}
                      loadingText="Resuming..."
                      disabled={!isBillingAdmin || subscriptionActionLoading !== null}
                    >
                      {subscription?.cancelAtPeriodEnd ? "Keep subscription" : "Resume subscription"}
                    </GlassButton>
                  )}
                </div>
                <GlassButton
                  variant="ghost"
                  size="sm"
                  onClick={handleOpenPortal}
                  isLoading={portalLoading}
                  loadingText="Opening portal..."
                  disabled={!isBillingAdmin || portalLoading}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{needsPayment ? "Update payment details" : "Manage invoices and billing"}</span>
                </GlassButton>
                </div>
              </div>
            </PermissionGate>

            {invoices.length > 0 && (
              <div className={cn(CONSOLE_SUBCARD, "p-3.5 space-y-2")}>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-secondary font-medium">Recent billing receipts</span>
                  <span className="text-[11px] text-ink-muted">{invoices.length} record{invoices.length === 1 ? "" : "s"}</span>
                </div>
                <div className="space-y-1.5">
                  {invoices.map((inv) => (
                    <div key={inv.id} className="flex items-center justify-between text-xs py-1 border-b border-divider last:border-b-0">
                      <span className="text-ink font-mono">
                        ${inv.amount.toFixed(2)} {inv.currency} · {inv.status}
                      </span>
                      <div className="flex items-center gap-3 text-ink-muted">
                        <span>{new Date(inv.paidAt || inv.createdAt).toLocaleDateString()}</span>
                        {inv.receiptUrl && (
                          <a href={inv.receiptUrl} target="_blank" rel="noreferrer" className="text-action-hover hover:underline">
                            Receipt
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className={cn(CONSOLE_SUBCARD, "p-3 text-xs text-ink-secondary flex flex-wrap items-center justify-between gap-2")}>
              <span>Need multi-location SLAs or direct invoicing?</span>
              <a
                href={getSupportMailto("Plan Upgrade Inquiry")}
                className="text-action-hover hover:text-selected font-medium transition-colors"
              >
                Contact enterprise sales
              </a>
            </div>
          </div>
            );
          })()}

          {/* GDPR Article 20 & Article 17 Compliance */}
          <div className={cn(CONSOLE_PANEL, "space-y-4")}>
            <div className="flex items-center justify-between pb-3 border-b border-divider">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-action-hover" />
                <h3 className={CONSOLE_SECTION_TITLE}>GDPR & privacy compliance</h3>
              </div>
              <span className={CONSOLE_BADGE_LIVE}>EU Regulation 2016/679</span>
            </div>

            <p className="text-xs text-ink-secondary leading-relaxed">
              Your organization retains full control over personal data portability and automated erasure. Technical export/erasure tools do not by themselves constitute legal compliance advice.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={handleExportData}
                disabled={isExporting}
                className={cn(CONSOLE_BTN_SECONDARY, "py-2.5")}
              >
                {isExporting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5 text-action-hover" />}
                <span>Export data (Art. 20)</span>
              </button>

              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(true)}
                className={cn(CONSOLE_BTN_DANGER, "py-2.5")}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Erase All Data (Art. 17)</span>
              </button>
            </div>
          </div>

          {/* Live Usage, Add-on Marketplace & Invoices */}
          <BillingMarketplacePanel />

          {/* Digital Waivers & Health Intake */}
          <div className={cn(CONSOLE_PANEL, "space-y-4")}>
            <div className="flex items-center justify-between pb-3 border-b border-divider">
              <div className="flex items-center gap-2">
                <FileSignature className="w-4 h-4 text-action-hover" />
                <h3 className={CONSOLE_SECTION_TITLE}>Digital waivers & health intake</h3>
              </div>
              <span className={CONSOLE_BADGE_MUTED}>{intakeTemplates.length} templates</span>
            </div>

            <p className="text-xs text-ink-muted leading-relaxed">
              Encrypted pre-visit waivers and intake forms. Health responses are excluded from AI, analytics, marketing segmentation, and offline caches. Use synthetic data for testing until lawful special-category safeguards are established.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={newIntakeTitle}
                onChange={(e) => setNewIntakeTitle(e.target.value)}
                placeholder="Template title (e.g. Clinic Waiver)"
                className={cn(CONSOLE_INPUT, "px-3 py-2 text-xs sm:col-span-1")}
              />
              <select
                value={newIntakeCategory}
                onChange={(e) => setNewIntakeCategory(e.target.value as any)}
                className={cn(CONSOLE_INPUT, "px-3 py-2 text-xs")}
              >
                <option value="waiver">Standard Waiver</option>
                <option value="health_intake">Health Intake (Restricted)</option>
                <option value="consent">Consent Form</option>
              </select>
              <button
                type="button"
                onClick={handleCreateDefaultIntakeTemplate}
                className={CONSOLE_BTN_SECONDARY}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Publish template</span>
              </button>
            </div>

            {intakeTemplates.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-divider">
                <select
                  value={intakeTemplateId}
                  onChange={(e) => setIntakeTemplateId(e.target.value)}
                  className={cn(CONSOLE_INPUT, "px-3 py-2 text-xs")}
                >
                  {intakeTemplates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.title} (v{tpl.version})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={intakeCustomerName}
                  onChange={(e) => setIntakeCustomerName(e.target.value)}
                  placeholder="Customer name for link"
                  className={cn(CONSOLE_INPUT, "px-3 py-2 text-xs")}
                />
                <button
                  type="button"
                  disabled={!intakeCustomerName.trim()}
                  onClick={handleIssueIntakeLink}
                  className={CONSOLE_BTN_PRIMARY}
                >
                  <span>Issue intake link</span>
                </button>
              </div>
            )}

            {issuedIntakeLink && (
              <div className={cn(CONSOLE_SUBCARD, "p-2.5 flex items-center justify-between gap-2 text-xs")}>
                <span className="font-mono text-[11px] text-selected truncate">{issuedIntakeLink}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(issuedIntakeLink);
                    notify("success", "Intake link copied.");
                  }}
                  className={CONSOLE_BTN_SECONDARY}
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </button>
              </div>
            )}

            {intakeRequests.length > 0 && (
              <div className="space-y-1.5 max-h-48 overflow-y-auto console-scroll">
                {intakeRequests.slice(0, 10).map((req) => (
                  <div key={req.id} className={cn(CONSOLE_SUBCARD, "px-3 py-2 flex items-center justify-between gap-2 text-xs")}>
                    <div>
                      <span className="font-medium text-ink">{req.customerName}</span>
                      <span className="text-ink-muted ml-2">
                        {req.templateTitle || "Intake"} v{req.templateVersion} · {req.status}
                      </span>
                    </div>
                    {req.submissionId && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await crmFetch<{ submission?: any }>(`/api/intake/submissions/${req.submissionId}`);
                          if (res.ok && res.data?.submission) setViewedSubmission(res.data.submission);
                          else notify("error", res.error || "Admin permission required to decrypt submission.");
                        }}
                        className={CONSOLE_BTN_SECONDARY}
                      >
                        View signed
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {viewedSubmission && (
              <div className={cn(CONSOLE_SUBCARD, "p-3 space-y-2 text-xs border-action-hover/30")}>
                <div className="flex items-center justify-between">
                  <span className="font-medium text-ink">
                    {viewedSubmission.customerName} — {viewedSubmission.templateTitle}
                  </span>
                  <button
                    type="button"
                    onClick={() => setViewedSubmission(null)}
                    className="text-ink-muted hover:text-ink cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                {viewedSubmission.erased ? (
                  <p className="text-ink-muted">Submission erased on {viewedSubmission.erasedAt}.</p>
                ) : (
                  <pre className="text-[11px] font-mono text-ink-secondary bg-surface p-2 rounded overflow-x-auto">
                    {JSON.stringify(viewedSubmission.responses, null, 2)}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Infrastructure & Session */}
        <div className="space-y-4">
          <div className={cn(CONSOLE_PANEL, "space-y-3")}>
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-ink-secondary" />
              <h3 className={CONSOLE_SECTION_TITLE}>Data localization</h3>
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              Your database records, vector indexes, and telemetry reside on managed cloud infrastructure with TLS 1.3 transport and AES-256 storage encryption.
            </p>
            <div className="space-y-2 text-xs pt-1">
              <div className="flex items-center justify-between border-b border-divider pb-1.5">
                <span className="text-ink-muted">Primary region</span>
                <span className="font-mono text-[11px] text-ink">ap-northeast-1 (Tokyo)</span>
              </div>
              <div className="flex items-center justify-between border-b border-divider pb-1.5">
                <span className="text-ink-muted">Subscription billing</span>
                <span className="font-mono text-[11px] text-ink">USD ($)</span>
              </div>
              <div className="flex items-center justify-between border-b border-divider pb-1.5">
                <span className="text-ink-muted">Workspace currency</span>
                <span className="font-mono text-[11px] text-selected">USD ($) default</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Timezone</span>
                <span className="font-mono text-[11px] text-ink">UTC (configurable)</span>
              </div>
            </div>
          </div>

          <div className={cn(CONSOLE_PANEL, "space-y-3")}>
            <div className="flex items-center gap-2">
              <Key className="w-4 h-4 text-ink-secondary" />
              <h3 className={CONSOLE_SECTION_TITLE}>Tenant isolation</h3>
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              Multi-tenant architecture enforces PostgreSQL Row-Level Security (RLS) across all workspace database tables.
            </p>
            <span className={CONSOLE_BADGE_LIVE}>RLS enforced</span>
          </div>

          <div id="account-security-passkeys" className={cn(CONSOLE_PANEL, "space-y-3")}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Fingerprint className="w-4 h-4 text-action-hover" />
                <h3 className={CONSOLE_SECTION_TITLE}>Account security · Passkeys</h3>
              </div>
              <span className={passkeys.length > 0 ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>
                {passkeys.length} active
              </span>
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              Sign in faster using Windows Hello, Touch ID, Face ID, device PIN, or a hardware security key.
            </p>

            {!passkeySupported && (
              <p role="status" className="text-[11px] text-amber-300 bg-amber-400/10 border border-amber-400/25 rounded-lg px-2.5 py-2">
                This browser or origin does not support WebAuthn passkeys.
              </p>
            )}

            {passkeyNotice && (
              <p role="alert" className="text-[11px] text-state-error-ink bg-state-error/10 border border-state-error/25 rounded-lg px-2.5 py-2">
                {passkeyNotice}
              </p>
            )}

            <div className="space-y-2">
              <input
                type="text"
                maxLength={120}
                value={passkeyLabelInput}
                onChange={(e) => setPasskeyLabelInput(e.target.value)}
                placeholder="Device label (e.g. Work Laptop)"
                aria-label="Passkey device label"
                disabled={passkeyBusy || !passkeySupported}
                className={cn(CONSOLE_INPUT, "w-full px-3 py-2 text-base md:text-xs")}
              />
              <button
                type="button"
                data-testid="register-passkey-btn"
                onClick={handleRegisterPasskey}
                disabled={passkeyBusy || !passkeySupported}
                className={cn(CONSOLE_BTN_SECONDARY, "w-full py-2.5")}
              >
                {passkeyBusy ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Fingerprint className="w-3.5 h-3.5 text-action-hover" />
                )}
                <span>{passkeyBusy ? "Waiting for device..." : "Register passkey"}</span>
              </button>
            </div>

            {passkeysLoading ? (
              <p className="text-[11px] text-ink-muted">Loading passkeys...</p>
            ) : passkeys.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                {passkeys.map((pk) => (
                  <div
                    key={pk.id}
                    className={cn(CONSOLE_SUBCARD, "px-3 py-2 flex items-center justify-between gap-2 text-xs")}
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-ink truncate">{pk.friendlyName}</p>
                      <p className="text-[11px] text-ink-muted">
                        Added {new Date(pk.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeletePasskey(pk.id)}
                      disabled={passkeyBusy}
                      aria-label={`Remove passkey ${pk.friendlyName}`}
                      className="text-ink-muted hover:text-state-error-ink p-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-ink-muted">No passkeys registered on this account yet.</p>
            )}
          </div>

          <div className={cn(CONSOLE_PANEL, "space-y-3")}>
            <div className="flex items-center gap-2">
              <LogOut className="w-4 h-4 text-ink-secondary" />
              <h3 className={CONSOLE_SECTION_TITLE}>Session</h3>
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              Sign out of your active workspace session on this browser.
            </p>
            <button
              type="button"
              onClick={handleLogout}
              className={cn(CONSOLE_BTN_SECONDARY, "w-full py-2.5")}
            >
              Log out
            </button>
          </div>
        </div>
      </div>

      {/* Confirmation Modal for GDPR Right to Erasure */}
      <GlassModal
        open={deleteConfirmOpen}
        onClose={() => !isDeleting && setDeleteConfirmOpen(false)}
        disableClose={isDeleting}
        maxWidth="md"
        className="border-state-error/30"
        title={
          <span className="flex items-center gap-2.5 text-state-error-ink text-sm font-semibold">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>Permanent right to erasure</span>
          </span>
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-ink-secondary leading-relaxed">
            Are you sure you want to permanently delete all leads, conversations, messages, appointments, orders, and knowledge base chunks? This action cannot be undone.
          </p>
          <div className="flex justify-end gap-2 pt-3 border-t border-divider">
            <GlassButton
              variant="ghost"
              size="sm"
              type="button"
              disabled={isDeleting}
              onClick={() => setDeleteConfirmOpen(false)}
            >
              Cancel
            </GlassButton>
            <GlassButton
              variant="danger"
              size="sm"
              type="button"
              onClick={handleDeleteData}
              isLoading={isDeleting}
              loadingText="Deleting..."
            >
              Permanently delete all data
            </GlassButton>
          </div>
        </div>
      </GlassModal>

      {/* Instagram Business Account Onboarding Modal */}
      <GlassModal
        open={showIgModal}
        onClose={() => !igConnecting && setShowIgModal(false)}
        disableClose={igConnecting}
        maxWidth="md"
        title={
          <span className="flex items-center gap-2.5 text-ink text-sm font-semibold">
            <Instagram className="w-4 h-4 text-ink-secondary flex-shrink-0" />
            <span>Connect Instagram Business</span>
          </span>
        }
        subtitle="Meta Graph API Messaging Integration"
      >
        <div className="space-y-4 pt-1">
          <button
            type="button"
            onClick={async () => {
              await getAccessHeaders();
              window.location.href = "/api/meta/auth?channel=instagram";
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-[#1877F2] hover:bg-[#166fe5] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Continue with Meta / Instagram OAuth</span>
          </button>

          <div className="flex items-center gap-2 text-[11px] text-ink-muted">
            <div className="h-px flex-1 bg-ink/[0.08]" />
            <span>or enter credentials manually</span>
            <div className="h-px flex-1 bg-ink/[0.08]" />
          </div>

          <form onSubmit={handleConnectInstagram} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">
              Instagram Page or Account ID
            </label>
            <input
              type="text"
              value={igInputPageId}
              onChange={(e) => setIgInputPageId(e.target.value)}
              placeholder="e.g. 17841400000000001 or zenith_salon"
              className={cn(CONSOLE_INPUT, "w-full px-3.5 py-2.5 text-xs font-mono")}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">
              Page Access Token (AES-256 encrypted)
            </label>
            <input
              type="password"
              value={igInputToken}
              onChange={(e) => setIgInputToken(e.target.value)}
              placeholder="EAAG... (Meta Page Access Token)"
              className={cn(CONSOLE_INPUT, "w-full px-3.5 py-2.5 text-xs font-mono")}
            />
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-divider">
            <GlassButton
              variant="ghost"
              size="sm"
              type="button"
              disabled={igConnecting}
              onClick={() => setShowIgModal(false)}
            >
              Cancel
            </GlassButton>
            <GlassButton
              variant="primary"
              type="submit"
              size="sm"
              isLoading={igConnecting}
              loadingText="Connecting..."
            >
              Connect page
            </GlassButton>
          </div>
          </form>
        </div>
      </GlassModal>

      {/* Facebook Messenger Page Onboarding Modal */}
      <GlassModal
        open={showMessengerModal}
        onClose={() => !fbConnecting && !messengerSelectingPage && setShowMessengerModal(false)}
        disableClose={fbConnecting || messengerSelectingPage}
        maxWidth="md"
        title={
          <span className="flex items-center gap-2.5 text-ink text-sm font-semibold">
            <MessageSquare className="w-4 h-4 text-ink-secondary flex-shrink-0" />
            <span>Connect Facebook Messenger</span>
          </span>
        }
        subtitle="Meta Graph API Page Messaging Integration"
      >
        <div className="space-y-4 pt-1">
          {messengerPageChoices.length > 0 && (
            <div className="rounded-xl border border-action-hover/30 bg-raised p-3.5 space-y-3">
              <div>
                <h5 className="text-xs font-semibold text-ink">
                  Select Facebook Page from Meta Authorization
                </h5>
                <p className="text-[11px] text-ink-muted mt-0.5">
                  Choose the exact Page to connect for Messenger webhooks and Inbox messaging.
                </p>
              </div>
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {messengerPageChoices.map((p) => {
                  const isSelected = selectedMessengerPageId === p.pageId;
                  return (
                    <label
                      key={p.pageId}
                      className={cn(
                        "flex items-center justify-between gap-3 p-2.5 rounded-lg border cursor-pointer transition-colors",
                        isSelected
                          ? "border-action-hover bg-action-hover/10"
                          : "border-divider bg-surface hover:border-divider-strong"
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="radio"
                          name="messenger_oauth_page"
                          value={p.pageId}
                          checked={isSelected}
                          onChange={() => setSelectedMessengerPageId(p.pageId)}
                          className="accent-action-hover"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-ink truncate">
                            {p.pageName}
                          </div>
                          <div className="text-[11px] text-ink-muted font-mono truncate">
                            ID: {p.pageId}
                            {p.category ? ` · ${p.category}` : ""}
                            {p.hasInstagram ? " · Instagram linked" : ""}
                          </div>
                        </div>
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-action-hover shrink-0" />}
                    </label>
                  );
                })}
              </div>
              <div className="flex justify-end">
                <GlassButton
                  variant="primary"
                  size="sm"
                  type="button"
                  disabled={!selectedMessengerPageId || messengerSelectingPage}
                  isLoading={messengerSelectingPage}
                  loadingText="Connecting Page..."
                  onClick={handleSelectMessengerPage}
                >
                  Connect Selected Page
                </GlassButton>
              </div>
            </div>
          )}

          {messengerPagesEmptyNotice && messengerPageChoices.length === 0 && (
            <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">
              No authorized Facebook Pages were returned from Meta for Messenger. Confirm Page access was granted during Facebook Login and retry OAuth, or connect manually below.
            </div>
          )}

          <button
            type="button"
            onClick={async () => {
              await getAccessHeaders();
              window.location.href = "/api/meta/auth?channel=messenger";
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-[#1877F2] hover:bg-[#166fe5] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Continue with Facebook Messenger OAuth</span>
          </button>

          <div className="flex items-center gap-2 text-[11px] text-ink-muted">
            <div className="h-px flex-1 bg-ink/[0.08]" />
            <span>or enter Page credentials manually</span>
            <div className="h-px flex-1 bg-ink/[0.08]" />
          </div>

          <form onSubmit={handleConnectMessenger} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                Facebook Page ID
              </label>
              <input
                type="text"
                value={fbInputPageId}
                onChange={(e) => setFbInputPageId(e.target.value)}
                placeholder="e.g. 102938475610293"
                className={cn(CONSOLE_INPUT, "w-full px-3.5 py-2.5 text-xs font-mono")}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                Page Display Name (optional)
              </label>
              <input
                type="text"
                value={fbInputPageName}
                onChange={(e) => setFbInputPageName(e.target.value)}
                placeholder="e.g. StarX Flow Official"
                className={cn(CONSOLE_INPUT, "w-full px-3.5 py-2.5 text-xs")}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                Page Access Token (AES-256 encrypted)
              </label>
              <input
                type="password"
                value={fbInputToken}
                onChange={(e) => setFbInputToken(e.target.value)}
                placeholder="EAAG... (Meta Page Access Token)"
                className={cn(CONSOLE_INPUT, "w-full px-3.5 py-2.5 text-xs font-mono")}
              />
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t border-divider">
              <GlassButton
                variant="ghost"
                size="sm"
                type="button"
                disabled={fbConnecting}
                onClick={() => setShowMessengerModal(false)}
              >
                Cancel
              </GlassButton>
              <GlassButton
                variant="primary"
                type="submit"
                size="sm"
                isLoading={fbConnecting}
                loadingText="Connecting..."
              >
                Connect Page
              </GlassButton>
            </div>
          </form>
        </div>
      </GlassModal>

      {/* Meta Product Catalog Modal */}
      <GlassModal
        open={showCatalogModal}
        onClose={() => !catalogBusy && setShowCatalogModal(false)}
        disableClose={catalogBusy}
        maxWidth="lg"
        title={
          <span className="flex items-center gap-2.5 text-ink text-sm font-semibold">
            <Layers className="w-4 h-4 text-ink-secondary flex-shrink-0" />
            <span>Meta Product Catalog (Read-Only AI Knowledge)</span>
          </span>
        }
        subtitle="Connect & synchronize authorized Meta Commerce Catalogs for verified product answers"
      >
        <div className="space-y-4 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                await getAccessHeaders();
                window.location.href = "/api/meta/auth?channel=catalog";
              }}
              className="flex-1 min-w-[210px] py-2.5 px-4 rounded-xl bg-[#1877F2] hover:bg-[#166fe5] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Authorize via Meta OAuth (`catalog_management`)</span>
            </button>

            {catalogConnected && (
              <>
                <button
                  type="button"
                  disabled={catalogBusy}
                  onClick={() => handleConnectCatalogToken(undefined, true)}
                  className={cn(CONSOLE_BTN_SECONDARY, "py-2")}
                >
                  <RefreshCw className={cn("w-3.5 h-3.5", catalogBusy && "animate-spin")} />
                  <span>Rediscover Catalogs</span>
                </button>
                <button
                  type="button"
                  disabled={catalogBusy}
                  onClick={handleDisconnectCatalog}
                  className={cn(CONSOLE_BTN_DANGER, "py-2")}
                >
                  <Unlink className="w-3.5 h-3.5" />
                  <span>Disconnect</span>
                </button>
              </>
            )}
          </div>

          <form onSubmit={(e) => handleConnectCatalogToken(e, false)} className="space-y-2">
            <label className="block text-xs font-medium text-ink-secondary">
              {catalogConnected ? "Rotate Access Token or Add Catalog ID" : "Or enter Meta Access Token manually"}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="password"
                value={catalogInputToken}
                onChange={(e) => setCatalogInputToken(e.target.value)}
                placeholder="EAA... (catalog_management token)"
                className={cn(CONSOLE_INPUT, "sm:col-span-2 px-3 py-2 text-xs font-mono")}
              />
              <input
                type="text"
                value={catalogInputId}
                onChange={(e) => setCatalogInputId(e.target.value)}
                placeholder="Catalog ID (optional)"
                className={cn(CONSOLE_INPUT, "px-3 py-2 text-xs font-mono")}
              />
            </div>
            <div className="flex justify-end">
              <GlassButton variant="secondary" type="submit" size="sm" isLoading={catalogBusy}>
                {catalogConnected ? "Update / Discover" : "Connect Catalog"}
              </GlassButton>
            </div>
          </form>

          {/* Discovered Catalogs */}
          <div className="space-y-2 border-t border-divider pt-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-medium text-ink">
                Discovered Catalogs ({catalogList.length})
              </h4>
              <span className="text-[11px] text-ink-muted">
                Active items indexed: {catalogProductCount}
              </span>
            </div>

            {catalogList.length === 0 ? (
              <p className="text-xs text-ink-muted py-2">
                No Meta Product Catalogs discovered yet. Authorize a Meta Business account with `catalog_management` to browse your catalogs.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {catalogList.map((cat) => (
                  <div
                    key={cat.id}
                    className="p-3 rounded-lg bg-canvas-alt border border-divider flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-medium text-ink truncate">{cat.name}</span>
                          <span className="text-[10px] font-mono text-ink-muted">ID: {cat.externalCatalogId}</span>
                          <span className={cat.syncStatus === "error" ? "text-[10px] text-red-400" : cat.isSelected ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>
                            {cat.syncStatus === "error" ? "Error" : cat.isSelected ? `${cat.syncStatus} (${cat.lastSyncCount})` : "Unselected"}
                          </span>
                        </div>
                        <p className="text-[11px] text-ink-muted mt-0.5">
                          {cat.businessName ? `${cat.businessName} · ` : ""}
                          {cat.vertical || "Commerce"}
                          {cat.lastSyncedAt ? ` · Last synced: ${new Date(cat.lastSyncedAt).toLocaleString()}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {cat.isSelected && (
                          <button
                            type="button"
                            disabled={catalogSyncing}
                            onClick={() => handleSyncCatalogNow(cat.id)}
                            className={cn(CONSOLE_BTN_SECONDARY, "text-[11px] px-2.5 py-1")}
                          >
                            Sync
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={catalogSyncing}
                          onClick={() => handleToggleCatalogSelection(cat)}
                          className={cn(cat.isSelected ? CONSOLE_BTN_DANGER : CONSOLE_BTN_PRIMARY, "text-[11px] px-2.5 py-1")}
                        >
                          {cat.isSelected ? "Disable" : "Select & Sync"}
                        </button>
                      </div>
                    </div>
                    {cat.lastSyncError && (
                      <p className="text-[11px] text-red-300 bg-red-500/10 border border-red-500/20 rounded px-2 py-1">
                        {cat.lastSyncError}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {catalogPreviewProducts.length > 0 && (
            <div className="space-y-1.5 border-t border-divider pt-3">
              <h4 className="text-xs font-medium text-ink">Sample Synced Products (Read-Only)</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                {catalogPreviewProducts.slice(0, 6).map((p) => (
                  <div key={p.id} className="p-2 rounded bg-canvas-alt border border-divider text-[11px]">
                    <div className="font-medium text-ink truncate">{p.title}</div>
                    <div className="text-ink-muted flex items-center justify-between gap-2 mt-0.5">
                      <span>{p.formattedPrice || `${p.priceAmount ?? ""} ${p.currency || ""}`.trim() || "—"}</span>
                      <span className="capitalize">{p.availability}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end pt-2 border-t border-divider">
            <GlassButton variant="ghost" size="sm" type="button" onClick={() => setShowCatalogModal(false)}>
              Close
            </GlassButton>
          </div>
        </div>
      </GlassModal>
    </div>
  );
}
