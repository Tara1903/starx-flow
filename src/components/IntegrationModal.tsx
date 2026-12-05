"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Key,
  Save,
  Loader2,
  CheckCircle2,
  ShieldCheck,
  Copy,
  Activity,
  Facebook,
  Send,
  AlertTriangle,
  Bot,
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { syncAccessTokenCookie } from '../lib/auth/clientCookie';
import { crmFetch, type WorkspaceSelection } from '../lib/crm/crmApi';
import { useMetaEmbeddedSignup } from '../lib/integrations/whatsapp/useMetaEmbeddedSignup';

interface IntegrationModalProps {
  channelKey: string | null;
  isOpen: boolean;
  onClose: () => void;
}

interface WhatsAppVerifySnapshot {
  connected: boolean;
  mode: 'test' | 'production';
  phoneNumberId: string | null;
  wabaId: string | null;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  qualityRating: string | null;
  tokenMasked: string | null;
  tokenValid: boolean | null;
  tokenExpiresAt: string | null;
  graphApiVersion: string;
  graphReachable: boolean | null;
  autonomousAiEnabled: boolean;
  lastWebhookAt: string | null;
  lastApiSuccessAt: string | null;
  lastApiError: string | null;
  testRecipientMasked?: string | null;
  testRecipientConfigured?: boolean;
  templates?: Array<{ id: string; name: string; language: string; status: string }>;
}

export function IntegrationModal({ channelKey, isOpen, onClose }: IntegrationModalProps) {
  const updateChannelConnection = useAuthStore((s) => s.updateChannelConnection);
  const connectedChannels = useAuthStore((s) => s.connectedChannels);
  const fetchChannels = useAuthStore((s) => s.fetchChannels);

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waConnectMode, setWaConnectMode] = useState<'meta' | 'manual'>('meta');
  const [healthResult, setHealthResult] = useState<{
    healthy: boolean;
    vaultEncrypted: boolean;
    webhookSecretConfigured: boolean;
    verifyTokenConfigured?: boolean;
    webhookUrl: string;
    graphReachable: boolean | null;
    whatsapp?: WhatsAppVerifySnapshot;
  } | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  // WhatsApp test dispatch state
  const [testRecipient, setTestRecipient] = useState('');
  const [testMode, setTestMode] = useState<'template' | 'text'>('template');
  const [testTemplate, setTestTemplate] = useState('hello_world');
  const [testText, setTestText] = useState('Hello from StarX Flow WhatsApp Cloud API!');
  const [sendingTest, setSendingTest] = useState(false);
  const [testStatusMsg, setTestStatusMsg] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  // Form State
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const [widgetWorkspaceId, setWidgetWorkspaceId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || channelKey !== 'Web') return;
    let current = true;
    void crmFetch<WorkspaceSelection>('/api/team/workspaces', { cache: 'no-store' }).then(result => {
      if (current) setWidgetWorkspaceId(
        result.ok && !result.data?.selectionRequired ? result.data?.organizationId ?? null : null
      );
    });
    return () => { current = false; };
  }, [isOpen, channelKey]);

  const chatSnippet = widgetWorkspaceId
    ? `<script src="https://starx-flow.runs-on.dev/widget.js" data-org-id="${widgetWorkspaceId}" async></script>`
    : 'Select a verified workspace to generate the embed snippet.';

  const handleCopySnippet = () => {
    if (!widgetWorkspaceId) return;
    navigator.clipboard.writeText(chatSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const whatsappChannel = connectedChannels.find((c) => c.channelKey === 'WhatsApp');
  const isWhatsAppConnected =
    whatsappChannel?.isConnected || Boolean(healthResult?.whatsapp?.connected);
  const whatsappCreds = whatsappChannel?.credentials || {};

  const handleVerifyHealth = useCallback(async () => {
    if (!channelKey) return;
    setCheckingHealth(true);
    const res = await crmFetch<any>(
      `/api/integrations/channels/verify?channel=${encodeURIComponent(channelKey)}`
    );
    if (res.ok && res.data) {
      setHealthResult({
        healthy: Boolean(res.data.healthy),
        vaultEncrypted: Boolean(res.data.vaultEncrypted),
        webhookSecretConfigured: Boolean(res.data.webhookSecretConfigured),
        verifyTokenConfigured: Boolean(res.data.verifyTokenConfigured),
        webhookUrl: res.data.webhookUrl || '',
        graphReachable: res.data.graphReachable ?? null,
        whatsapp: res.data.whatsapp || undefined,
      });
    }
    setCheckingHealth(false);
  }, [channelKey]);

  const embeddedSignup = useMetaEmbeddedSignup({
    onSuccess: async () => {
      await fetchChannels();
      await handleVerifyHealth();
      setSuccess(true);
      setTimeout(() => setSuccess(false), 1500);
    },
    onError: (msg) => setError(msg),
  });

  useEffect(() => {
    if (isOpen && channelKey) {
      setSuccess(false);
      setError(null);
      setHealthResult(null);
      setTestStatusMsg(null);

      const existing = connectedChannels.find((c) => c.channelKey === channelKey);
      if (existing && existing.credentials) {
        // Never pre-fill secret access_token into editable password inputs
        const { access_token: _omit, ...safeCreds } = existing.credentials;
        setFormData(safeCreds);
      } else {
        setFormData({});
      }

      if (channelKey === 'WhatsApp') {
        void handleVerifyHealth();
      }
    }
  }, [isOpen, channelKey, connectedChannels, handleVerifyHealth]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen || !channelKey) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (channelKey === 'WhatsApp') {
      const res = await crmFetch('/api/integrations/channels/connect', {
        method: 'POST',
        body: JSON.stringify({
          channelKey: 'WhatsApp',
          credentials: {
            phone_number_id: (formData.phone_number_id || '').trim(),
            ...(formData.waba_id?.trim() ? { waba_id: formData.waba_id.trim() } : {}),
            access_token: (formData.access_token || '').trim(),
            autonomous_ai_enabled: false,
          },
        }),
      });
      setLoading(false);
      if (!res.ok) {
        setError(res.error || 'Failed to validate and store WhatsApp Cloud API credentials.');
        return;
      }
      await fetchChannels();
      await handleVerifyHealth();
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
      }, 1500);
      return;
    }

    if (channelKey && ['SMS', 'Reviews', 'Web'].includes(channelKey)) {
      await crmFetch('/api/integrations/channels/connect', {
        method: 'POST',
        body: JSON.stringify({ channelKey, credentials: formData }),
      });
    }

    const { error: submitError } = await updateChannelConnection(channelKey, true, formData);
    setLoading(false);

    if (submitError) {
      setError(submitError);
    } else {
      setSuccess(true);
      setTimeout(() => {
        onClose();
      }, 1500);
    }
  };

  const handleToggleAutonomousAi = async () => {
    const current = Boolean(healthResult?.whatsapp?.autonomousAiEnabled);
    setLoading(true);
    setError(null);
    const res = await crmFetch('/api/integrations/channels/connect', {
      method: 'POST',
      body: JSON.stringify({
        channelKey: 'WhatsApp',
        credentials: {
          settings_only: true,
          autonomous_ai_enabled: !current,
          mode: healthResult?.whatsapp?.mode || 'test',
        },
      }),
    });
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Failed to update autonomous reply setting');
      return;
    }
    await handleVerifyHealth();
    await fetchChannels();
  };

  const handleSendWhatsAppTest = async () => {
    if (sendingTest) return;
    setSendingTest(true);
    setTestStatusMsg(null);
    setError(null);

    const res = await crmFetch<{
      success: boolean;
      messageId?: string;
      recipient?: string;
      error?: string;
    }>('/api/integrations/whatsapp/test', {
      method: 'POST',
      body: JSON.stringify({
        ...(testRecipient.trim() ? { to: testRecipient.trim() } : {}),
        mode: testMode,
        templateName: testTemplate,
        templateLanguage: 'en_US',
        ...(testMode === 'text' ? { text: testText } : {}),
      }),
    });

    setSendingTest(false);
    if (res.ok && res.data?.success) {
      setTestStatusMsg(
        `Sent to ${res.data.recipient} (wamid: ${res.data.messageId?.slice(0, 20)}…)`
      );
      await handleVerifyHealth();
    } else {
      setError(res.error || res.data?.error || 'Test WhatsApp send failed');
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm(`Are you sure you want to disconnect ${channelKey}?`)) {
      return;
    }

    setLoading(true);
    setError(null);

    if (channelKey && ['SMS', 'Reviews', 'Web', 'WhatsApp'].includes(channelKey)) {
      await crmFetch('/api/integrations/channels/connect', {
        method: 'POST',
        body: JSON.stringify({ channelKey, credentials: {}, disconnect: true }),
      });
    }

    const { error: disconnectError } = await updateChannelConnection(channelKey, false, {});
    setLoading(false);

    if (disconnectError) {
      setError(disconnectError);
    } else {
      setSuccess(true);
      setTimeout(() => {
        onClose();
      }, 1500);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const renderWhatsAppConnected = () => {
    const wa = healthResult?.whatsapp;
    const isExpired = wa?.tokenValid === false;
    const phoneDisplay = wa?.displayPhoneNumber || whatsappCreds.display_phone_number;
    const phoneIdDisplay = wa?.phoneNumberId || whatsappCreds.phone_number_id;
    const wabaDisplay = wa?.wabaId || whatsappCreds.waba_id;
    const mode = wa?.mode || whatsappCreds.mode || 'test';
    const tokenMasked = wa?.tokenMasked || whatsappCreds.token_masked;

    return (
      <div className="space-y-4 text-left">
        <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-500/[0.04] border border-emerald-500/20">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h4 className="text-white font-semibold text-sm truncate">
                  {wa?.verifiedName || 'Meta Cloud API'}
                </h4>
                <span
                  className={
                    mode === 'test'
                      ? 'text-[10px] px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-300 border border-amber-400/25 uppercase font-mono'
                      : 'text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 uppercase font-mono'
                  }
                >
                  {mode}
                </span>
              </div>
              <p className="text-xs text-zinc-400 font-mono truncate">
                {phoneDisplay || (phoneIdDisplay ? `ID: ${phoneIdDisplay}` : 'Connected')}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-mono text-emerald-400 shrink-0">
            {wa?.graphApiVersion || 'v25.0'}
          </span>
        </div>

        {isExpired && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Access token expired or invalid</p>
                <p className="text-[11px] text-amber-200/80">
                  Reconnect with Meta or update credentials to restore outbound delivery.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void embeddedSignup.launch()}
              disabled={embeddedSignup.launching}
              className="px-2.5 py-1.5 rounded-lg bg-amber-400 text-black font-semibold text-[11px] hover:bg-amber-300 shrink-0 cursor-pointer"
            >
              {embeddedSignup.launching ? 'Reconnecting...' : 'Reconnect'}
            </button>
          </div>
        )}

        <div className="p-3 rounded-xl bg-white/[0.02] border border-white/10 text-[11px] space-y-1.5">
          {phoneIdDisplay && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">Phone Number ID</span>
              <span className="font-mono text-zinc-200">{phoneIdDisplay}</span>
            </div>
          )}
          {wabaDisplay && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">WABA ID</span>
              <span className="font-mono text-zinc-200">{wabaDisplay}</span>
            </div>
          )}
          {tokenMasked && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">Access Token</span>
              <span className="font-mono text-zinc-200">{tokenMasked}</span>
            </div>
          )}
          {wa?.tokenExpiresAt && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">Token Expires</span>
              <span className="font-mono text-zinc-200">
                {new Date(wa.tokenExpiresAt).toLocaleDateString()}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-400">Last Webhook</span>
            <span className="font-mono text-zinc-200">
              {wa?.lastWebhookAt ? new Date(wa.lastWebhookAt).toLocaleString() : 'None yet'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-400">Last API Success</span>
            <span className="font-mono text-zinc-200">
              {wa?.lastApiSuccessAt ? new Date(wa.lastApiSuccessAt).toLocaleString() : 'Pending'}
            </span>
          </div>
        </div>

        {/* Webhook URL */}
        {healthResult?.webhookUrl && (
          <div className="p-3 rounded-xl bg-white/[0.02] border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-zinc-400 font-medium">Callback Webhook URL</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(healthResult.webhookUrl);
                  setCopiedWebhook(true);
                  setTimeout(() => setCopiedWebhook(false), 1800);
                }}
                className="text-[11px] text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                {copiedWebhook ? <CheckCircle2 className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedWebhook ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <p className="text-[11px] font-mono text-zinc-300 truncate">{healthResult.webhookUrl}</p>
          </div>
        )}

        {/* Autonomous AI Reply Toggle */}
        <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/10">
          <div className="flex items-start gap-2.5">
            <Bot className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-medium text-white">Autonomous AI Replies</p>
              <p className="text-[11px] text-zinc-400">
                Disabled by default during testing. Inbound messages still appear in Inbox.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleToggleAutonomousAi}
            disabled={loading}
            className={
              wa?.autonomousAiEnabled
                ? 'px-2.5 py-1 rounded-lg text-[11px] font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 cursor-pointer'
                : 'px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/5 text-zinc-300 border border-white/10 cursor-pointer'
            }
          >
            {wa?.autonomousAiEnabled ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        {/* Test Message Dispatch */}
        <div className="p-3 rounded-xl bg-white/[0.02] border border-white/10 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white">Send Test Message</span>
            <div className="flex gap-1 text-[10px]">
              <button
                type="button"
                onClick={() => setTestMode('template')}
                className={`px-2 py-0.5 rounded cursor-pointer ${
                  testMode === 'template' ? 'bg-emerald-500/20 text-emerald-300' : 'text-zinc-400'
                }`}
              >
                Template
              </button>
              <button
                type="button"
                onClick={() => setTestMode('text')}
                className={`px-2 py-0.5 rounded cursor-pointer ${
                  testMode === 'text' ? 'bg-emerald-500/20 text-emerald-300' : 'text-zinc-400'
                }`}
              >
                Text
              </button>
            </div>
          </div>

          <input
            type="text"
            value={testRecipient}
            onChange={(e) => setTestRecipient(e.target.value)}
            placeholder={
              wa?.testRecipientConfigured
                ? `Default test recipient (${wa.testRecipientMasked || 'configured'})`
                : 'Recipient phone (+918360818034)'
            }
            className="w-full glass-input rounded-lg px-3 py-1.5 text-xs text-white font-mono outline-none"
          />

          {testMode === 'template' ? (
            <select
              aria-label="Test WhatsApp template"
              value={testTemplate}
              onChange={(e) => setTestTemplate(e.target.value)}
              className="w-full glass-input rounded-lg px-3 py-1.5 text-xs text-white outline-none"
            >
              {(wa?.templates && wa.templates.length > 0
                ? wa.templates
                : [{ id: 'hello_world', name: 'hello_world', language: 'en_US', status: 'APPROVED' }]
              ).map((t) => (
                <option key={t.id} value={t.name} className="bg-canvas-alt">
                  {t.name} ({t.language})
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={testText}
              onChange={(e) => setTestText(e.target.value)}
              placeholder="Test text (requires open 24h customer window)"
              className="w-full glass-input rounded-lg px-3 py-1.5 text-xs text-white outline-none"
            />
          )}

          {testStatusMsg && (
            <p className="text-[11px] text-emerald-400 font-mono">{testStatusMsg}</p>
          )}

          <button
            type="button"
            onClick={handleSendWhatsAppTest}
            disabled={sendingTest}
            className="w-full bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-medium text-xs py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {sendingTest ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{sendingTest ? 'Dispatching...' : 'Send Live Test'}</span>
          </button>
        </div>
      </div>
    );
  };

  const renderFields = () => {
    switch (channelKey) {
      case 'WhatsApp':
        if (isWhatsAppConnected) {
          return renderWhatsAppConnected();
        }

        return (
          <div className="space-y-4">
            <div className="flex bg-white/[0.03] p-1 rounded-xl border border-white/10 text-xs">
              <button
                type="button"
                onClick={() => setWaConnectMode('meta')}
                className={`flex-1 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                  waConnectMode === 'meta' ? 'bg-blue-500/20 text-blue-300' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {embeddedSignup.enabled ? 'Meta Embedded Signup' : 'Meta OAuth'}
              </button>
              <button
                type="button"
                onClick={() => setWaConnectMode('manual')}
                className={`flex-1 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                  waConnectMode === 'manual' ? 'bg-emerald-500/20 text-emerald-300' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Dev / Test Credentials
              </button>
            </div>

            {waConnectMode === 'manual' ? (
              <div className="space-y-3 text-left">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-400">Phone Number ID *</label>
                  <input
                    type="text"
                    name="phone_number_id"
                    value={formData.phone_number_id || ''}
                    onChange={handleChange}
                    required
                    placeholder="e.g. 1496185106908509"
                    className="w-full glass-input rounded-lg px-3.5 py-2 text-xs text-white font-mono outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-400">WhatsApp Business Account ID (WABA)</label>
                  <input
                    type="text"
                    name="waba_id"
                    value={formData.waba_id || ''}
                    onChange={handleChange}
                    placeholder="e.g. 1123185203876500"
                    className="w-full glass-input rounded-lg px-3.5 py-2 text-xs text-white font-mono outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-400">Access Token *</label>
                  <input
                    type="password"
                    name="access_token"
                    value={formData.access_token || ''}
                    onChange={handleChange}
                    required
                    placeholder="EAA..."
                    className="w-full glass-input rounded-lg px-3.5 py-2 text-xs text-white font-mono outline-none"
                  />
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Developer / test fallback: validated live against Meta Graph API and encrypted server-side via AES-256-GCM.
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-4 space-y-3.5">
                <p className="text-xs text-zinc-400 text-center leading-relaxed">
                  {embeddedSignup.enabled
                    ? 'Onboard your WhatsApp Business Account directly via Meta Embedded Signup with automatic webhook subscription.'
                    : 'Link your WhatsApp Business Cloud API account securely by signing in with Meta.'}
                </p>
                {embeddedSignup.statusMessage && (
                  <p className="text-[11px] text-emerald-300 font-mono text-center">
                    {embeddedSignup.statusMessage}
                  </p>
                )}
                <button
                  type="button"
                  disabled={embeddedSignup.launching}
                  onClick={() => void embeddedSignup.launch()}
                  className="w-full bg-[#1877F2] hover:bg-[#1864D9] disabled:opacity-50 text-white font-semibold text-sm py-3 rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  {embeddedSignup.launching ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Facebook className="w-5 h-5 fill-current" />
                  )}
                  <span>
                    {embeddedSignup.launching
                      ? 'Completing Meta Onboarding...'
                      : embeddedSignup.enabled
                        ? 'Connect WhatsApp with Meta'
                        : 'Continue with Facebook'}
                  </span>
                </button>
              </div>
            )}
          </div>
        );

      case 'Instagram':
        if (isConnected) {
          return (
            <div className="flex flex-col items-center justify-center py-4 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-pink-500/10 border border-pink-500/20 flex items-center justify-center">
                <ShieldCheck className="w-8 h-8 text-pink-400" />
              </div>
              <h4 className="text-white font-bold text-base">Instagram Connected</h4>
              <p className="text-[11px] text-zinc-400">Your AI Bot is listening to Instagram DMs.</p>
            </div>
          );
        }

        return (
          <div className="flex flex-col items-center justify-center py-6 space-y-4">
            <div className="text-center space-y-2">
              <h4 className="text-sm font-bold text-white">Connect with Meta</h4>
              <p className="text-xs text-zinc-400 max-w-xs leading-relaxed">
                Automatically link your Instagram Professional account by securely logging in with Facebook.
              </p>
            </div>
            <a
              href="/api/meta/auth?channel=instagram"
              onClick={async (e) => {
                e.preventDefault();
                await syncAccessTokenCookie();
                window.location.href = '/api/meta/auth?channel=instagram';
              }}
              className="w-full bg-[#1877F2] hover:bg-[#1864D9] text-white font-semibold text-sm py-3 rounded-xl transition-all shadow-md flex items-center justify-center gap-2"
            >
              <Facebook className="w-5 h-5 fill-current" />
              Continue with Facebook
            </a>
          </div>
        );

      case 'SMS':
        return (
          <>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">Twilio Account SID</label>
              <input
                type="text"
                name="twilio_sid"
                value={formData.twilio_sid || ''}
                onChange={handleChange}
                required
                placeholder="ACXXXXXXXXXXXXXXXXX"
                className="w-full glass-input rounded-lg px-4 py-2.5 text-sm text-white outline-none focus:border-blue-500/50"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">Twilio Auth Token</label>
              <input
                type="password"
                name="twilio_token"
                value={formData.twilio_token || ''}
                onChange={handleChange}
                required
                placeholder="****************"
                className="w-full glass-input rounded-lg px-4 py-2.5 text-sm text-white outline-none focus:border-blue-500/50"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">Twilio Phone Number</label>
              <input
                type="text"
                name="twilio_phone"
                value={formData.twilio_phone || ''}
                onChange={handleChange}
                required
                placeholder="+1234567890"
                className="w-full glass-input rounded-lg px-4 py-2.5 text-sm text-white outline-none focus:border-blue-500/50"
              />
            </div>
          </>
        );

      case 'Web':
        return (
          <div className="space-y-4">
            <div className="bg-cyan-500/10 border border-cyan-500/20 p-4 rounded-xl space-y-3">
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-cyan-50">Embed the Chat Widget</h4>
                <p className="text-xs text-cyan-200/70 leading-relaxed">
                  Copy the snippet below and paste it just before <code>&lt;/body&gt;</code>.
                </p>
              </div>
              <div className="relative group">
                <pre className="bg-black/45 p-4 rounded-lg overflow-x-auto text-[11px] text-zinc-300 font-mono border border-white/10 leading-relaxed">
                  <code>{chatSnippet}</code>
                </pre>
                <button
                  type="button"
                  onClick={handleCopySnippet}
                  disabled={!widgetWorkspaceId}
                  aria-label="Copy embed snippet"
                  className="absolute top-2 right-2 p-2 bg-white/10 hover:bg-white/20 rounded-md transition-colors flex items-center justify-center backdrop-blur-sm border border-white/10 cursor-pointer"
                >
                  {copied ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-white" />}
                </button>
              </div>
            </div>
          </div>
        );

      default:
        return (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-400">API Key / Token</label>
            <input
              type="password"
              name="api_key"
              value={formData.api_key || ''}
              onChange={handleChange}
              required
              placeholder="Enter API Key"
              className="glass-input w-full rounded-xl px-4 py-2.5 text-sm text-white"
            />
          </div>
        );
    }
  };

  const isConnected =
    channelKey === 'WhatsApp'
      ? isWhatsAppConnected
      : connectedChannels.find((c) => c.channelKey === channelKey)?.isConnected;

  const showSubmitSaveButton =
    !isConnected &&
    ((channelKey !== 'WhatsApp' && channelKey !== 'Instagram') ||
      (channelKey === 'WhatsApp' && waConnectMode === 'manual'));

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto"
      >
        <motion.div
          initial={{ scale: 0.95, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.95, y: 20 }}
          className="w-full max-w-md glass-card-obsidian rounded-2xl border border-emerald-500/20 overflow-hidden my-auto"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-5 border-b border-white/5 bg-white/[0.02]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                <Key className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">
                  {channelKey === 'WhatsApp' ? 'WhatsApp Cloud API' : `Connect ${channelKey}`}
                </h3>
                <p className="text-xs text-zinc-400">
                  {isConnected ? 'Configuration linked' : 'Enter your API credentials'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close integration modal"
              className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto console-scroll">
            {error && (
              <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-xs text-red-400">
                {error}
              </div>
            )}

            {success ? (
              <div className="flex flex-col items-center justify-center py-6 text-center">
                <CheckCircle2 className="w-12 h-12 text-emerald-400 mb-3" />
                <h4 className="text-white font-bold text-lg mb-1">
                  {isConnected ? 'Configuration Updated' : 'Successfully Connected'}
                </h4>
                <p className="text-zinc-400 text-xs">
                  Your credentials have been securely stored on the server.
                </p>
              </div>
            ) : (
              renderFields()
            )}

            {!success && (
              <div className="space-y-2.5 pt-2">
                {healthResult && (
                  <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 text-[11px] space-y-1 text-left">
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-400">AES-256 Vault</span>
                      <span className={healthResult.vaultEncrypted ? 'text-emerald-400' : 'text-amber-300'}>
                        {healthResult.vaultEncrypted ? 'Encrypted' : 'Env / Standard'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-400">Webhook Signature (HMAC)</span>
                      <span className={healthResult.webhookSecretConfigured ? 'text-emerald-400' : 'text-amber-300'}>
                        {healthResult.webhookSecretConfigured ? 'Configured' : 'Secret missing'}
                      </span>
                    </div>
                    {channelKey === 'WhatsApp' && (
                      <div className="flex items-center justify-between">
                        <span className="text-zinc-400">Graph API Reachability</span>
                        <span
                          className={
                            healthResult.graphReachable === true
                              ? 'text-emerald-400'
                              : healthResult.graphReachable === false
                                ? 'text-red-400'
                                : 'text-zinc-400'
                          }
                        >
                          {healthResult.graphReachable === true
                            ? 'Reachable'
                            : healthResult.graphReachable === false
                              ? 'Error / Expired'
                              : 'Pending'}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {isConnected ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleVerifyHealth}
                      disabled={checkingHealth}
                      className="w-full bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200 border border-white/10 font-medium text-xs py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {checkingHealth ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Activity className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                      Verify Webhook &amp; Token Health
                    </button>
                    <button
                      type="button"
                      onClick={handleDisconnect}
                      disabled={loading}
                      className="w-full bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 font-semibold text-sm py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                      {loading ? 'Disconnecting...' : `Disconnect ${channelKey}`}
                    </button>
                  </div>
                ) : showSubmitSaveButton ? (
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-action hover:bg-action-hover text-on-action font-semibold text-sm py-3 rounded-xl transition-all shadow-md flex items-center justify-center gap-2 border border-white/20 cursor-pointer"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    {loading
                      ? 'Validating & Saving...'
                      : channelKey === 'Web'
                        ? 'Mark as Embedded'
                        : 'Validate & Connect'}
                  </button>
                ) : null}
              </div>
            )}
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
