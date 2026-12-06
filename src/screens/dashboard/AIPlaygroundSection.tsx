import React from "react";
import { AIConfigPanel } from "../../components/dashboard/AIConfigPanel";
import { AIChatTester } from "../../components/dashboard/AIChatTester";
import { ContextualQuotaBanner } from "../../components/commercial/ContextualQuotaBanner";

export function AIPlaygroundSection() {
  return (
    <div className="space-y-4 animate-[fade-in_0.4s_ease-out]">
      <ContextualQuotaBanner resource="ai_credits_per_month" label="AI Credits" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left panel: Prompt Instructions, Tone selector, Save button */}
        <AIConfigPanel />

        {/* Right panel: Live interactive Gemini AI sandbox testing console */}
        <AIChatTester />
      </div>
    </div>
  );
}
