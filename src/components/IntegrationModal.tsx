"use client";
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Key, Save, Loader2, CheckCircle2, ShieldCheck, Shield, Copy, Activity } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { supabase } from '../lib/supabase';
import { syncAccessTokenCookie } from '../lib/auth/clientCookie';
import { crmFetch, type WorkspaceSelection } from '../lib/crm/crmApi';
import { cn } from '../lib/utils';

import { Facebook } from 'lucide-react';

interface IntegrationModalProps {
  channelKey: string | null;
  isOpen: boolean;
  onClose: () => void;
}

export function IntegrationModal({ channelKey, isOpen, onClose }: IntegrationModalProps) {
  const updateChannelConnection = useAuthStore(s => s.updateChannelConnection);
  const connectedChannels = useAuthStore(s => s.connectedChannels);
  
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [healthResult, setHealthResult] = useState<{
    healthy: boolean;
    vaultEncrypted: boolean;
    webhookSecretConfigured: boolean;
    webhookUrl: string;
    graphReachable: boolean | null;
  } | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  // Form State
  const [formData, setFormData] = useState<Record<string, string>>({});
  
  // Snippet Copy State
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

  // WhatsApp connection state helpers
  const whatsappChannel = connectedChannels.find(c => c.channelKey === 'WhatsApp');
  const isWhatsAppConnected = whatsappChannel?.isConnected || false;
  const whatsappCreds = whatsappChannel?.credentials || {};

  useEffect(() => {
    if (isOpen && channelKey) {
      setSuccess(false);
      setError(null);
      setHealthResult(null);
      
      // Pre-fill existing credentials if they exist
      const existing = connectedChannels.find(c => c.channelKey === channelKey);
      if (existing && existing.credentials) {
        setFormData(existing.credentials);
      } else {
        setFormData({});
      }
    }
  }, [isOpen, channelKey, connectedChannels]);

  // Handle Escape Key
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

  const handleVerifyHealth = async () => {
    if (!channelKey || checkingHealth) return;
    setCheckingHealth(true);
    const res = await crmFetch<any>(
      `/api/integrations/channels/verify?channel=${encodeURIComponent(channelKey)}`
    );
    if (res.ok && res.data) {
      setHealthResult({
        healthy: Boolean(res.data.healthy),
        vaultEncrypted: Boolean(res.data.vaultEncrypted),
        webhookSecretConfigured: Boolean(res.data.webhookSecretConfigured),
        webhookUrl: res.data.webhookUrl || '',
        graphReachable: res.data.graphReachable ?? null,
      });
    }
    setCheckingHealth(false);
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
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const renderFields = () => {
    switch (channelKey) {
      case 'WhatsApp':
        if (isWhatsAppConnected) {
          return (
            <div className="flex flex-col items-center justify-center py-4 text-center space-y-4">
              <div className="relative">
                <div className="w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                  <ShieldCheck className="w-8 h-8 text-emerald-400" />
                </div>
                <span className="absolute bottom-0 right-0 w-4 h-4 bg-emerald-500 border-2 border-[#0a0a0a] rounded-full" />
              </div>
              <div className="space-y-1">
                <h4 className="text-white font-bold text-base">Meta API Connected</h4>
                {whatsappCreds.phone_number_id && (
                  <p className="text-emerald-400 font-mono text-sm">Phone ID: {whatsappCreds.phone_number_id}</p>
                )}
              </div>
              <div className="bg-emerald-500/5 border border-emerald-500/10 p-3 rounded-lg flex gap-2 items-start text-left w-full">
                <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full mt-1.5 flex-shrink-0" />
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Your AI Bot is active and listening via Meta Webhooks. Any message from customers will be processed automatically.
                </p>
              </div>
            </div>
          );
        }

        return (
          <div className="flex flex-col items-center justify-center py-6 space-y-4">
            <div className="text-center space-y-2">
              <h4 className="text-sm font-bold text-white">Connect with Meta</h4>
              <p className="text-xs text-zinc-400 max-w-xs leading-relaxed">
                Automatically link your WhatsApp Business and Instagram accounts by securely logging in with Facebook.
              </p>
            </div>
            
            <a 
              href="/api/meta/auth"
              onClick={async (e) => {
                e.preventDefault();
                await syncAccessTokenCookie();
                window.location.href = '/api/meta/auth';
              }}
              className="w-full bg-[#1877F2] hover:bg-[#1864D9] text-white font-semibold text-sm py-3 rounded-xl transition-all shadow-md flex items-center justify-center gap-2"
            >
              <Facebook className="w-5 h-5 fill-current" />
              Continue with Facebook
            </a>
            
            <div className="flex items-start gap-2 mt-4">
              <div className="w-1.5 h-1.5 bg-[#1877F2] rounded-full mt-1.5 flex-shrink-0" />
              <p className="text-[11px] text-zinc-400 leading-relaxed text-left">
                By connecting, you allow StarX to manage messages and access basic profile information for your connected pages.
              </p>
            </div>
          </div>
        );
      case 'Instagram':
        if (isConnected) {
          return (
            <div className="flex flex-col items-center justify-center py-4 text-center space-y-4">
              <div className="relative">
                <div className="w-16 h-16 rounded-full bg-pink-500/10 border border-pink-500/20 flex items-center justify-center">
                  <ShieldCheck className="w-8 h-8 text-pink-400" />
                </div>
                <span className="absolute bottom-0 right-0 w-4 h-4 bg-pink-500 border-2 border-[#0a0a0a] rounded-full" />
              </div>
              <div className="space-y-1">
                <h4 className="text-white font-bold text-base">Instagram Connected</h4>
              </div>
              <div className="bg-pink-500/5 border border-pink-500/10 p-3 rounded-lg flex gap-2 items-start text-left w-full">
                <div className="w-1.5 h-1.5 bg-pink-500 rounded-full mt-1.5 flex-shrink-0" />
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Your AI Bot is active and listening to Instagram DMs.
                </p>
              </div>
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
                type="text" name="twilio_sid" value={formData.twilio_sid || ''} onChange={handleChange} required
                placeholder="ACXXXXXXXXXXXXXXXXX" className="w-full glass-input rounded-lg px-4 py-2.5 text-sm text-white outline-none focus:border-blue-500/50"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">Twilio Auth Token</label>
              <input 
                type="password" name="twilio_token" value={formData.twilio_token || ''} onChange={handleChange} required
                placeholder="****************" className="w-full glass-input rounded-lg px-4 py-2.5 text-sm text-white outline-none focus:border-blue-500/50"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">Twilio Phone Number</label>
              <input 
                type="text" name="twilio_phone" value={formData.twilio_phone || ''} onChange={handleChange} required
                placeholder="+1234567890" className="w-full glass-input rounded-lg px-4 py-2.5 text-sm text-white outline-none focus:border-blue-500/50"
              />
            </div>
          </>
        );
      case 'Web':
        return (
          <div className="space-y-4">
            <div className="bg-cyan-500/10 border border-cyan-500/20 p-4 rounded-xl space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-1.5 h-1.5 bg-cyan-400 rounded-full mt-1.5" />
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-cyan-50">Embed the Chat Widget</h4>
                  <p className="text-xs text-cyan-200/70 leading-relaxed">
                    Copy the snippet below and paste it just before the closing <code>&lt;/body&gt;</code> tag of your website.
                  </p>
                </div>
              </div>
              <div className="relative group">
                <pre className="bg-black/45 p-4 rounded-lg overflow-x-auto text-[11px] text-zinc-300 font-mono border border-white/10 leading-relaxed">
                  <code>{chatSnippet}</code>
                </pre>
                <button 
                  type="button"
                  onClick={handleCopySnippet}
                  disabled={!widgetWorkspaceId}
                  className="absolute top-2 right-2 p-2 bg-white/10 hover:bg-white/20 rounded-md transition-colors flex items-center justify-center backdrop-blur-sm border border-white/10"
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
              type="password" name="api_key" value={formData.api_key || ''} onChange={handleChange} required
              placeholder="Enter API Key" className="glass-input w-full rounded-xl px-4 py-2.5 text-sm text-white"
            />
          </div>
        );
    }
  };

  const isConnected = channelKey === 'WhatsApp' ? isWhatsAppConnected : connectedChannels.find(c => c.channelKey === channelKey)?.isConnected;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
        className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      >
        <motion.div
          initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }}
          className="w-full max-w-md glass-card-obsidian rounded-2xl border border-emerald-500/20 overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-5 border-b border-white/5 bg-white/[0.02]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                <Key className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">
                  {channelKey === 'WhatsApp' ? 'WhatsApp (Meta API)' : `Connect ${channelKey}`}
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
          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {error && (
              <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-xs text-red-400">
                {error}
              </div>
            )}
            
            {success ? (
              <div className="flex flex-col items-center justify-center py-6 text-center">
                <CheckCircle2 className="w-12 h-12 text-emerald-400 mb-3" />
                <h4 className="text-white font-bold text-lg mb-1">
                  {isConnected ? 'Successfully Disconnected' : 'Successfully Connected'}
                </h4>
                <p className="text-zinc-400 text-xs">
                  {isConnected ? 'Session removed.' : 'Your credentials have been securely stored.'}
                </p>
              </div>
            ) : (
              <>
                {renderFields()}
                {(!isConnected && channelKey !== 'WhatsApp' && channelKey !== 'Instagram') && (
                  <div className="bg-white/[0.02] border border-white/5 p-3 rounded-lg flex gap-2 items-start mt-2">
                    <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full mt-1.5 flex-shrink-0" />
                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                      Your credentials are encrypted and stored securely. We will never share these keys with third parties.
                    </p>
                  </div>
                )}
              </>
            )}

            {!success && (
              <div className="space-y-2.5 pt-2">
                {healthResult && (
                  <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 text-[11px] space-y-1 text-left">
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-400">AES-256 Vault</span>
                      <span className={healthResult.vaultEncrypted ? 'text-emerald-400' : 'text-amber-300'}>
                        {healthResult.vaultEncrypted ? 'Encrypted' : 'Standard'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-400">Webhook Signature</span>
                      <span className={healthResult.webhookSecretConfigured ? 'text-emerald-400' : 'text-amber-300'}>
                        {healthResult.webhookSecretConfigured ? 'Configured' : 'Secret missing'}
                      </span>
                    </div>
                    {healthResult.webhookUrl && (
                      <p className="text-[11px] text-zinc-400 font-mono truncate pt-0.5">{healthResult.webhookUrl}</p>
                    )}
                  </div>
                )}

                {isConnected ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleVerifyHealth}
                      disabled={checkingHealth}
                      className="w-full bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200 border border-white/10 font-medium text-xs py-2.5 rounded-xl transition-all flex items-center justify-center gap-2"
                    >
                      {checkingHealth ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Activity className="w-3.5 h-3.5 text-emerald-400" />}
                      Verify Webhook & Vault Health
                    </button>
                    <button
                      type="button"
                      onClick={handleDisconnect}
                      disabled={loading}
                      className="w-full bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 font-semibold text-sm py-3 rounded-xl transition-all flex items-center justify-center gap-2"
                    >
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                      {loading ? 'Disconnecting...' : `Disconnect ${channelKey}`}
                    </button>
                  </div>
                ) : (channelKey !== 'WhatsApp' && channelKey !== 'Instagram') ? (
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-[#28dfa0] hover:bg-[#34e7a8] text-[#041f13] font-semibold text-sm py-3 rounded-xl transition-all shadow-md flex items-center justify-center gap-2 border border-white/20"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    {loading ? 'Saving...' : (channelKey === 'Web' ? 'Mark as Embedded' : 'Save & Connect')}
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
