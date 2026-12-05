import React from "react";
import { MessageSquare, Layers, Radio } from "lucide-react";
import { useDashboardStore } from "../../store/dashboardStore";
import { CONSOLE_BTN_PRIMARY, CONSOLE_BTN_SECONDARY } from "../../lib/consoleSurface";

export function ConversationEmpty() {
  const setActiveSection = useDashboardStore((s) => s.setActiveSection);

  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-surface h-full select-none">
      <div className="w-12 h-12 rounded-xl bg-raised border border-divider flex items-center justify-center mb-4 text-ink-muted">
        <MessageSquare className="w-5 h-5" strokeWidth={1.65} />
      </div>

      <h2 className="text-sm font-medium text-ink">No conversation selected</h2>
      <p className="text-xs text-ink-muted mt-1.5 max-w-[280px] leading-relaxed">
        Select a thread from the left list or wait for inbound messages from connected channels.
      </p>

      <div className="mt-5 flex flex-col xs:flex-row items-center gap-2.5">
        <button
          type="button"
          onClick={() => setActiveSection("workflows")}
          className={CONSOLE_BTN_PRIMARY}
        >
          <Layers className="w-3.5 h-3.5" strokeWidth={1.65} />
          <span>View workflows</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection("channels")}
          className={CONSOLE_BTN_SECONDARY}
        >
          <Radio className="w-3.5 h-3.5 text-ink-secondary" strokeWidth={1.65} />
          <span>Check channels</span>
        </button>
      </div>
    </div>
  );
}
