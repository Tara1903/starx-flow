"use client";

import React from 'react';
import { useRouter } from 'next/navigation';

import { useAuthStore } from '../../../store/authStore';
import { useOnboardingStore } from '../../../store/onboardingStore';
import { StepCard } from '../../../components/setup/StepCard';
import { ConfettiOverlay } from '../../../components/setup/ConfettiOverlay';
import { crmFetch } from '@/lib/crm/crmApi';
import { PartyPopper, Check, ArrowRight } from 'lucide-react';

export default function LaunchStep() {
  const router = useRouter();
  const [error, setError] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const { user } = useAuthStore();
  const { connectedChannels } = useAuthStore();
  const { completeOnboarding, completedSteps, aiConfig } = useOnboardingStore();

  // Count active channels
  const activeChannels = connectedChannels.filter(c => c.isConnected);
  const connectedCount = activeChannels.length;

  const handleLaunch = async () => {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      if (completedSteps.includes('ai')) {
        const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
        const hours = aiConfig.businessHours;
        const openingHours = Object.fromEntries(days.map(day => [
          day, { closed: !hours.days.includes(day.slice(0, 3).replace(/^./, char => char.toUpperCase())), open: hours.start, close: hours.end },
        ]));
        const result = await crmFetch('/api/receptionist/settings', {
          method: 'PUT',
          body: JSON.stringify({
            businessName: aiConfig.businessName.trim() || user?.businessName || undefined,
            timezone: hours.timezone,
            openingHours,
            faqs: aiConfig.faqs,
            handoffRules: aiConfig.handoffRules,
            customInstructions: 'Use a ' + aiConfig.tone.toLowerCase() + ' tone and a ' + aiConfig.responseStyle + ' response style.',
          }),
        });
        if (!result.ok) throw new Error(result.error || 'Assistant configuration could not be saved.');
      }
      await completeOnboarding();
      router.replace('/dashboard');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save setup. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <StepCard>
      
      {/* RENDER DYNAMIC CONFETTI */}
      <ConfettiOverlay count={120} active={true} />

      <div className="flex flex-col items-center text-center max-w-xl mx-auto py-6 relative">
        
        {/* Glow circle behind icon */}
        <div className="absolute top-0 w-36 h-36 bg-emerald-500/15 rounded-full blur-2xl pointer-events-none" />
        
        <div className="relative mb-6">
          <div className="absolute inset-0 bg-emerald-500/20 rounded-full blur-xl animate-pulse" />
          <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 success-icon-enter shadow-[0_0_20px_rgba(40,223,160,0.2)]">
            <PartyPopper className="w-8 h-8" />
          </div>
        </div>

        <h1 className="font-editorial text-3xl sm:text-4xl font-bold tracking-tight text-white mb-2 leading-[1.1]">
          Review your <span className="text-gradient-emerald">workspace setup</span>
        </h1>
        
        <p className="text-ink-secondary text-xs md:text-sm leading-relaxed mb-8 max-w-md font-normal">
          Save your workspace settings and open the dashboard. Check each channel with a live test before relying on it for customer messages.
        </p>

        {/* Milestone Cards Summary */}
        <div className="w-full space-y-3 mb-8 text-left">
          <h4 className="text-[11px] font-mono font-bold text-ink-secondary/70 uppercase tracking-wider block px-1">
            Setup Summary & Accomplishments
          </h4>
          
          <div className="grid gap-2.5">
            
            {/* Account Setup */}
            <div className="glass-panel flex items-center justify-between p-3.5 rounded-xl border border-emerald-500/20">
              <div className="flex items-center gap-3">
                <div className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                  <Check className="w-3.5 h-3.5 stroke-[3px]" />
                </div>
                <div>
                  <h5 className="text-xs font-bold text-white">Business Profile Active</h5>
                  <p className="text-[10px] text-ink-secondary mt-0.5 font-normal">Profile personalization configured for {user?.name || 'Owner'}.</p>
                </div>
              </div>
            </div>

            {/* Channels Summary */}
            <div className="glass-panel flex items-center justify-between p-3.5 rounded-xl border border-emerald-500/20">
              <div className="flex items-center gap-3">
                <div className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                  <Check className="w-3.5 h-3.5 stroke-[3px]" />
                </div>
                <div>
                  <h5 className="text-xs font-bold text-white">Channel configuration</h5>
                  <p className="text-[10px] text-ink-secondary mt-0.5 font-normal">
                    {connectedCount === 0 
                      ? 'No channels marked connected.'
                      : `${connectedCount} channel(s) marked connected: ${activeChannels.map(c => c.channelKey).join(', ')}.`}
                  </p>
                </div>
              </div>
            </div>

            {/* AI brain */}
            <div className="glass-panel flex items-center justify-between p-3.5 rounded-xl border border-emerald-500/20">
              <div className="flex items-center gap-3">
                <div className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                  <Check className="w-3.5 h-3.5 stroke-[3px]" />
                </div>
                <div>
                  <h5 className="text-xs font-bold text-white">Assistant configuration</h5>
                  <p className="text-[10px] text-ink-secondary mt-0.5 font-normal">{completedSteps.includes('ai') ? aiConfig.tone + ' tone with ' + aiConfig.faqs.length + ' FAQ entries.' : 'Assistant configuration skipped.'}</p>
                </div>
              </div>
            </div>

          </div>
        </div>

        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        {/* Action Button */}
        <button
          disabled={saving}
          onClick={handleLaunch}
          className="spatial-btn-primary w-full py-4 text-sm flex items-center justify-center gap-2 group cursor-pointer shadow-[0_0_25px_rgba(40,223,160,0.3)] hover:shadow-[0_0_35px_rgba(40,223,160,0.45)]"
        >
          <span>Launch My Command Center Dashboard</span>
          <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
        </button>

      </div>
    </StepCard>
  );
}
