"use client";

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { useAuthStore } from '../../../store/authStore';
import { useOnboardingStore } from '../../../store/onboardingStore';
import { StepCard } from '../../../components/setup/StepCard';
import { StepHeader } from '../../../components/setup/StepHeader';
import { syncAccessTokenCookie } from '../../../lib/auth/clientCookie';
import { crmFetch } from '../../../lib/crm/crmApi';
import { useMetaEmbeddedSignup } from '../../../lib/integrations/whatsapp/useMetaEmbeddedSignup';
import { Loader2, ArrowRight, ShieldCheck, Key } from 'lucide-react';

export default function WhatsAppStep() {
  const router = useRouter();
  const { connectedChannels, fetchChannels } = useAuthStore();
  const { completeStep, skipStep } = useOnboardingStore();

  const [loading, setLoading] = useState(false);
  const [errorDetails, setErrorDetails] = useState('');
  const [connectionMode, setConnectionMode] = useState<'meta' | 'manual'>('meta');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [accessTokenInput, setAccessTokenInput] = useState('');
  const [wabaChoices, setWabaChoices] = useState<
    Array<{
      wabaId: string;
      wabaName: string;
      phoneNumberId: string;
      displayPhoneNumber?: string | null;
      verifiedName?: string | null;
      businessName?: string | null;
    }>
  >([]);
  const [selectedWabaKey, setSelectedWabaKey] = useState('');
  const [selectingWaba, setSelectingWaba] = useState(false);

  const whatsappChannel = connectedChannels.find(c => c.channelKey === 'WhatsApp');
  const isWhatsAppConnected = whatsappChannel?.isConnected || false;
  const whatsappCreds = whatsappChannel?.credentials || {};
  const connectionModeLabel =
    whatsappCreds.mode === 'test' ? 'Meta Cloud API (Test Mode)' : 'Connected via Official Cloud API';

  const embeddedSignup = useMetaEmbeddedSignup({
    onSuccess: async () => {
      await fetchChannels();
    },
    onError: (msg) => setErrorDetails(msg),
  });

  useEffect(() => {
    fetchChannels();
    let active = true;
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    if (params?.get('selectWhatsApp') === '1') {
      crmFetch<{
        hasSelection?: boolean;
        wabas?: Array<{
          wabaId: string;
          wabaName: string;
          phoneNumberId: string;
          displayPhoneNumber?: string | null;
          verifiedName?: string | null;
          businessName?: string | null;
        }>;
      }>('/api/integrations/whatsapp/select-waba').then((res) => {
        if (!active || !res.ok || !res.data?.wabas?.length) return;
        setWabaChoices(res.data.wabas);
        setSelectedWabaKey(`${res.data.wabas[0].wabaId}:${res.data.wabas[0].phoneNumberId}`);
      });
    }
    return () => {
      active = false;
    };
  }, [fetchChannels]);

  const handleConfirmWabaSelection = async () => {
    if (!selectedWabaKey) return;
    const [chosenWabaId, chosenPhoneId] = selectedWabaKey.split(':');
    if (!chosenWabaId || !chosenPhoneId) return;
    setErrorDetails('');
    setSelectingWaba(true);
    const res = await crmFetch<{ success?: boolean }>('/api/integrations/whatsapp/select-waba', {
      method: 'POST',
      body: JSON.stringify({ wabaId: chosenWabaId, phoneNumberId: chosenPhoneId }),
    });
    if (res.ok) {
      setWabaChoices([]);
      await fetchChannels();
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', '/setup/whatsapp');
      }
    } else {
      setErrorDetails(res.error || 'Failed to connect selected WhatsApp Business number.');
    }
    setSelectingWaba(false);
  };

  const handleFacebookLogin = async () => {
    setErrorDetails('');
    if (embeddedSignup.enabled) {
      await embeddedSignup.launch();
      return;
    }
    setLoading(true);
    await syncAccessTokenCookie();
    window.location.href = '/api/meta/auth?channel=whatsapp&returnTo=setup';
  };

  const handleManualCloudConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorDetails('');
    setLoading(true);
    const res = await crmFetch('/api/integrations/channels/connect', {
      method: 'POST',
      body: JSON.stringify({
        channelKey: 'WhatsApp',
        credentials: {
          phone_number_id: phoneNumberId.trim(),
          ...(wabaId.trim() ? { waba_id: wabaId.trim() } : {}),
          access_token: accessTokenInput.trim(),
        },
      }),
    });
    if (res.ok) {
      await fetchChannels();
    } else {
      setErrorDetails(res.error || 'Failed to store WhatsApp Cloud API credentials.');
    }
    setLoading(false);
  };

  const handleDisconnect = async () => {
    if (!window.confirm('Are you sure you want to disconnect WhatsApp?')) {
      return;
    }

    setLoading(true);
    await crmFetch('/api/integrations/channels/connect', {
      method: 'POST',
      body: JSON.stringify({ channelKey: 'WhatsApp', credentials: {}, disconnect: true }),
    });
    await fetchChannels();
    setLoading(false);
  };

  const handleNext = async () => {
    await completeStep('whatsapp');
    router.push('/setup/instagram');
  };

  const handleSkip = async () => {
    await skipStep('whatsapp');
    router.push('/setup/instagram');
  };

  return (
    <StepCard>
      <StepHeader 
        stepNumber={2} 
        totalSteps={6}
        title="Connect WhatsApp" 
        description="Link your WhatsApp Business account securely via Meta. This is a one-click automated process."
        timeEstimate="~1 min"
      />

      <div className="mt-6 flex flex-col items-center">
        
        {isWhatsAppConnected ? (
          <div className="w-full max-w-md p-6 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.02] flex flex-col items-center text-center space-y-4 animate-scale">
            <div className="relative">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                <ShieldCheck className="w-8 h-8 text-emerald-400" />
              </div>
              <span className="absolute bottom-0 right-0 w-4 h-4 bg-emerald-500 border-2 border-divider-strong rounded-full animate-pulse" />
            </div>
            
            <div className="space-y-1">
              <h3 className="text-base font-bold text-white">WhatsApp Connected!</h3>
              <p className="text-zinc-400 text-xs font-mono">Status: {connectionModeLabel}</p>
              {(whatsappCreds.waba_name || whatsappCreds.display_phone_number) && (
                <p className="text-emerald-300 text-xs font-mono pt-1">
                  {[whatsappCreds.waba_name, whatsappCreds.display_phone_number].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>

            <div className="text-xs text-zinc-400 leading-relaxed glass-panel border border-white/[0.04] p-3 rounded-xl w-full">
              Your AI Assistant is securely linked to WhatsApp and ready to handle incoming messages.
            </div>

            <div className="w-full space-y-2 mt-4">
              <button
                onClick={handleNext}
                className="w-full py-3 bg-white text-black rounded-xl font-bold text-xs hover:bg-zinc-200 transition-colors flex items-center justify-center gap-2 group"
              >
                <span>Proceed to Next Step</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </button>

              <button
                onClick={handleDisconnect}
                disabled={loading}
                className="w-full py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 rounded-xl font-medium text-xs transition-colors flex items-center justify-center gap-2 mt-2"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Disconnect Account</span>}
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-md animate-fade-in flex flex-col items-center">
            
            {wabaChoices.length > 0 && (
              <div className="p-5 mb-5 w-full rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.04] space-y-3 text-left">
                <div>
                  <h4 className="text-sm font-semibold text-white">
                    Select WhatsApp Business Number from Meta Authorization
                  </h4>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Choose the exact authorized WhatsApp Business Account and phone number to connect.
                  </p>
                </div>
                <div className="space-y-2">
                  {wabaChoices.map((choice) => {
                    const key = `${choice.wabaId}:${choice.phoneNumberId}`;
                    return (
                      <label
                        key={key}
                        className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                          selectedWabaKey === key
                            ? 'border-emerald-400 bg-emerald-500/10'
                            : 'border-white/10 bg-black/30 hover:border-white/25'
                        }`}
                      >
                        <input
                          type="radio"
                          name="whatsappWabaChoice"
                          value={key}
                          checked={selectedWabaKey === key}
                          onChange={() => setSelectedWabaKey(key)}
                          className="mt-1 accent-emerald-400"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white">
                            {choice.wabaName}
                            {choice.displayPhoneNumber ? ` (${choice.displayPhoneNumber})` : ''}
                          </div>
                          <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                            WABA: {choice.wabaId} · Phone ID: {choice.phoneNumberId}
                            {choice.businessName ? ` · ${choice.businessName}` : ''}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
                <button
                  type="button"
                  disabled={selectingWaba || !selectedWabaKey}
                  onClick={handleConfirmWabaSelection}
                  className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black rounded-xl font-bold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  {selectingWaba ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  <span>Connect Selected WhatsApp Number</span>
                </button>
              </div>
            )}

            {/* Connection Mode Selector */}
            <div className="flex bg-white/[0.03] p-1 rounded-xl mb-6 w-full border border-white/10">
              <button
                onClick={() => setConnectionMode('meta')}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${
                  connectionMode === 'meta' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30 shadow-lg' : 'text-zinc-400 hover:text-zinc-300'
                }`}
              >
                {embeddedSignup.enabled ? 'Meta Embedded Signup' : 'Meta OAuth (Official API)'}
              </button>
              <button
                onClick={() => setConnectionMode('manual')}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${
                  connectionMode === 'manual' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-lg' : 'text-zinc-400 hover:text-zinc-300'
                }`}
              >
                Dev / Test Credentials
              </button>
            </div>

            {connectionMode === 'meta' ? (
              <div className="p-6 mb-6 w-full rounded-2xl border border-blue-500/20 bg-blue-500/[0.02] flex flex-col items-center text-center">
                <p className="text-sm text-zinc-400 mb-4">
                  {embeddedSignup.enabled
                    ? 'Onboard your WhatsApp Business Account via Meta Embedded Signup with server-side code exchange, AES-256-GCM encryption, and automatic webhook subscription.'
                    : 'Securely connect your WhatsApp Business Cloud account via signed server OAuth with AES-256-GCM encryption. Supports messaging and inbound voice-note transcription.'}
                </p>
                {embeddedSignup.statusMessage && (
                  <p className="text-xs text-emerald-300 font-mono mb-3">{embeddedSignup.statusMessage}</p>
                )}
                
                <button
                  onClick={handleFacebookLogin}
                  disabled={loading || embeddedSignup.launching}
                  className="w-full py-3 bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-50 text-white rounded-xl font-bold text-sm transition-colors flex items-center justify-center gap-3 shadow-lg shadow-blue-500/20"
                >
                  {loading || embeddedSignup.launching ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current">
                        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.469h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.469h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                      </svg>
                      <span>{embeddedSignup.enabled ? 'Connect WhatsApp with Meta' : 'Connect with Facebook'}</span>
                    </>
                  )}
                </button>

                {errorDetails && (
                  <div className="w-full p-3 mt-4 bg-red-500/10 border border-red-500/20 rounded-xl text-left">
                    <p className="text-xs text-red-400 font-medium">{errorDetails}</p>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleManualCloudConnect} className="p-6 mb-6 w-full rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.02] flex flex-col space-y-3 text-left">
                <div className="text-xs text-zinc-400 leading-relaxed">
                  Paste your Meta WhatsApp Cloud API credentials (stored AES-256-GCM encrypted on the server).
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Phone Number ID *</label>
                  <input
                    type="text"
                    required
                    value={phoneNumberId}
                    onChange={(e) => setPhoneNumberId(e.target.value)}
                    placeholder="e.g. 1496185106908509"
                    className="w-full rounded-xl bg-black/50 border border-white/10 px-3 py-2 text-xs text-white font-mono outline-none focus:border-emerald-500/50"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">WhatsApp Business Account ID (WABA ID)</label>
                  <input
                    type="text"
                    value={wabaId}
                    onChange={(e) => setWabaId(e.target.value)}
                    placeholder="e.g. 1123185203876500"
                    className="w-full rounded-xl bg-black/50 border border-white/10 px-3 py-2 text-xs text-white font-mono outline-none focus:border-emerald-500/50"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Access Token *</label>
                  <input
                    type="password"
                    required
                    value={accessTokenInput}
                    onChange={(e) => setAccessTokenInput(e.target.value)}
                    placeholder="EAA..."
                    className="w-full rounded-xl bg-black/50 border border-white/10 px-3 py-2 text-xs text-white font-mono outline-none focus:border-emerald-500/50"
                  />
                </div>
                {errorDetails && (
                  <div className="p-2.5 bg-red-500/10 border border-red-500/20 rounded-lg text-xs text-red-400">
                    {errorDetails}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-400 text-black rounded-xl font-bold text-xs transition-colors flex items-center justify-center gap-2"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Key className="w-4 h-4" />}
                  <span>Encrypt &amp; Connect Cloud API</span>
                </button>
              </form>
            )}

            <div className="flex gap-4 w-full items-center justify-center pt-2 border-t border-white/5">
              <button
                onClick={handleSkip}
                className="text-zinc-400 hover:text-zinc-300 font-medium text-xs transition-colors"
              >
                Skip WhatsApp connection for now
              </button>
            </div>
          </div>
        )}
      </div>
    </StepCard>
  );
}
