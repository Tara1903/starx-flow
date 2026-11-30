'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2 } from 'lucide-react';
import { StepCard } from '../../../components/setup/StepCard';
import { StepHeader } from '../../../components/setup/StepHeader';
import { crmFetch } from '../../../lib/crm/crmApi';
import { useOnboardingStore } from '../../../store/onboardingStore';

const channels = ['WhatsApp', 'Instagram', 'SMS'] as const;
const previewQuestion = 'What are your business hours?';

type TestChannel = (typeof channels)[number];

interface ChannelCheck {
  success: boolean;
  connected: boolean;
  vaultEncrypted: boolean;
  webhookSecretConfigured: boolean;
  graphReachable: boolean | null;
}

interface AssistantPreview {
  success: boolean;
  reply: string;
  provider: string;
}

export default function TestStep() {
  const router = useRouter();
  const { completeStep, skipStep, aiConfig } = useOnboardingStore();
  const [channel, setChannel] = useState<TestChannel>('WhatsApp');
  const [channelCheck, setChannelCheck] = useState<ChannelCheck | null>(null);
  const [channelError, setChannelError] = useState('');
  const [checking, setChecking] = useState(false);
  const [preview, setPreview] = useState<AssistantPreview | null>(null);
  const [previewError, setPreviewError] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [continuing, setContinuing] = useState(false);

  const checkChannel = async () => {
    setChecking(true);
    setChannelError('');
    setChannelCheck(null);
    try {
      const result = await crmFetch<ChannelCheck>(`/api/integrations/channels/verify?channel=${encodeURIComponent(channel)}`, {
        cache: 'no-store',
      });
      if (!result.ok || !result.data?.success) {
        setChannelError('The channel check is unavailable. Try again or continue setup.');
        return;
      }
      setChannelCheck(result.data);
    } finally {
      setChecking(false);
    }
  };

  const runPreview = async () => {
    setPreviewing(true);
    setPreviewError('');
    setPreview(null);
    try {
      const result = await crmFetch<AssistantPreview>('/api/ai/sandbox', {
        method: 'POST',
        body: JSON.stringify({ message: previewQuestion, channel: 'Sandbox', tone: aiConfig.tone, enableTools: false }),
      });
      if (!result.ok || !result.data?.success || typeof result.data.reply !== 'string' || !result.data.reply.trim()) {
        setPreviewError('The assistant did not return a preview. Try again or continue without a preview.');
        return;
      }
      if (result.data.provider !== 'gemini' && result.data.provider !== 'nvidia' && result.data.provider !== 'fallback') {
        setPreviewError('The preview response could not be verified. Try again or continue without a preview.');
        return;
      }
      setPreview(result.data);
    } finally {
      setPreviewing(false);
    }
  };

  const handleNext = async () => {
    setContinuing(true);
    if (preview && preview.provider !== 'fallback') await completeStep('test');
    else await skipStep('test');
    router.push('/setup/launch');
  };

  const channelLabel = channel === 'SMS' ? 'SMS / Twilio' : channel;

  return (
    <StepCard>
      <StepHeader
        stepNumber={6}
        totalSteps={7}
        title="Check Your Setup"
        description="Inspect a channel's saved configuration and preview an assistant reply. A live message round trip is a separate check."
        timeEstimate="~2 min"
      />

      <div className="mt-6 grid items-start gap-6 md:grid-cols-2">
        <section aria-labelledby="channel-check-title" className="glass-panel space-y-4 rounded-xl p-4">
          <h2 id="channel-check-title" className="text-sm font-bold text-white">Channel configuration</h2>
          <div className="space-y-2">
            <label htmlFor="setup-test-channel" className="block text-xs text-zinc-300">Channel</label>
            <select
              id="setup-test-channel"
              value={channel}
              disabled={checking}
              onChange={(event) => {
                setChannel(event.currentTarget.value as TestChannel);
                setChannelCheck(null);
                setChannelError('');
              }}
              className="w-full rounded-lg border border-white/15 bg-zinc-950 px-3 py-2 text-sm text-white"
            >
              {channels.map((value) => (
                <option key={value} value={value}>{value === 'SMS' ? 'SMS / Twilio' : value}</option>
              ))}
            </select>
          </div>
          <button type="button" onClick={checkChannel} disabled={checking} className="spatial-btn-primary flex items-center gap-2 px-3 py-2 text-xs disabled:opacity-60">
            {checking && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
            {checking ? 'Checking channel…' : 'Check channel setup'}
          </button>
          {channelError && <p role="alert" className="text-xs text-red-300">{channelError}</p>}
          {channelCheck && (
            <div role="status" className="space-y-2 rounded-lg border border-white/10 p-3 text-xs text-zinc-300">
              {!channelCheck.connected ? (
                <p>No connection is saved for {channelLabel}.</p>
              ) : (
                <>
                  <p>{channelLabel} connection is saved.</p>
                  <p>{channelCheck.vaultEncrypted ? 'Server credential storage is encrypted.' : 'Encrypted credentials could not be verified.'}</p>
                  {(channel === 'WhatsApp' || channel === 'Instagram') && (
                    <p>{channelCheck.webhookSecretConfigured ? 'A webhook signing secret is configured.' : 'The webhook signing secret is missing.'}</p>
                  )}
                  <p>
                    {channelCheck.graphReachable === true ? 'The provider responded to a connection check.' :
                      channelCheck.graphReachable === false ? 'The provider connection check failed.' : 'Provider connectivity is unverified.'}
                  </p>
                </>
              )}
              <p>Message delivery is unverified. Test inbound and outbound messages before relying on this channel.</p>
            </div>
          )}
        </section>

        <section aria-labelledby="assistant-preview-title" className="glass-panel space-y-4 rounded-xl p-4">
          <h2 id="assistant-preview-title" className="text-sm font-bold text-white">Assistant preview</h2>
          <p className="text-xs leading-relaxed text-zinc-300">Ask a sample question in the sandbox. External messaging and assistant actions are disabled during the preview.</p>
          <p className="rounded-lg border border-white/10 p-3 text-xs text-zinc-200">{previewQuestion}</p>
          <button type="button" onClick={runPreview} disabled={previewing} className="spatial-btn-primary flex items-center gap-2 px-3 py-2 text-xs disabled:opacity-60">
            {previewing && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
            {previewing ? 'Running preview…' : 'Run assistant preview'}
          </button>
          {previewError && <p role="alert" className="text-xs text-red-300">{previewError}</p>}
          {preview && (
            <div role="status" className="space-y-2 rounded-lg border border-white/10 p-3 text-xs text-zinc-200">
              <p className="font-semibold">{preview.provider === 'fallback' ? 'Fallback preview' : 'Sandbox reply'}</p>
              {preview.provider === 'fallback' && <p>The AI provider did not return this reply. Try again to check the provider-backed assistant.</p>}
              <p className="whitespace-pre-wrap break-words">{preview.reply}</p>
            </div>
          )}
        </section>
      </div>

      <button
        type="button"
        onClick={handleNext}
        disabled={continuing || previewing || checking}
        className="spatial-btn-primary mt-6 flex w-full items-center justify-center gap-2 py-3 text-sm disabled:opacity-60"
      >
        {preview && preview.provider !== 'fallback' ? 'Continue to setup summary' : 'Continue without a provider preview'}
        <ArrowRight aria-hidden="true" className="h-4 w-4" />
      </button>
    </StepCard>
  );
}
