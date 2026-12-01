"use client";

import React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, PhoneOff } from 'lucide-react';
import { StepCard } from '../../../components/setup/StepCard';
import { StepHeader } from '../../../components/setup/StepHeader';

export default function SMSStep() {
  const router = useRouter();

  return (
    <StepCard>
      <StepHeader
        stepNumber={4}
        totalSteps={6}
        title="SMS / Twilio (Deferred)"
        description="SMS and Twilio telephony are deferred from StarX Flow 1.0 and remain unavailable in production."
        timeEstimate="Deferred"
      />

      <div className="w-full max-w-md p-6 mt-6 rounded-2xl border border-white/10 bg-white/[0.02] flex flex-col items-center text-center space-y-4 mx-auto">
        <div className="w-14 h-14 rounded-2xl bg-zinc-900 border border-white/10 flex items-center justify-center text-zinc-400">
          <PhoneOff className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base font-bold text-white">Deferred in StarX Flow 1.0</h3>
          <p className="text-zinc-400 text-xs leading-relaxed">
            Use Official WhatsApp Cloud API, Instagram DM, Facebook Messenger, Resend Email, and Embeddable Web Chat for 1.0 customer messaging.
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.push('/setup/ai')}
          className="w-full py-3 bg-white text-black rounded-xl font-bold text-xs hover:bg-zinc-200 transition-colors flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>Continue to AI Assistant Setup</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </StepCard>
  );
}
