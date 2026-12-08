"use client";

import React, { useEffect, useState } from "react";
import { Settings, PenTool, Check, Brain, RefreshCw } from "lucide-react";
import { useAuthStore, type Workflow } from "../../store/authStore";
import { crmFetch } from "../../lib/crm/crmApi";
import type { BusinessReceptionistProfile } from "../../lib/ai/businessProfileService";
import type { AIPersonalityConfig } from "../../lib/ai/personality";
import { PersonalityLanguageControls } from "../ai/PersonalityLanguageControls";
import {
  CONSOLE_PANEL,
  CONSOLE_SUBCARD,
  CONSOLE_INPUT,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_SECTION_TITLE,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";

export function AIConfigPanel() {
  const workflows = useAuthStore((s) => s.workflows);
  const updatePrompt = useAuthStore((s) => s.updateWorkflowPrompt);
  const selectedId = useAuthStore((s) => s.selectedWorkflowId);

  const selected = workflows.find((w) => w.id === selectedId) || workflows[0];

  const [editPrompt, setEditPrompt] = useState(selected?.customPrompt || "");
  const [editTone, setEditTone] = useState<Workflow["aiTone"]>(selected?.aiTone || "Friendly");
  const [savedFlag, setSavedFlag] = useState(false);

  const [personality, setPersonality] = useState<AIPersonalityConfig>({
    tone: "professional",
    responseLength: "balanced",
    emojiUsage: "minimal",
    greetingStyle: "warm",
    terminologyLevel: "balanced",
    addressPreference: "neutral",
    multilingualMode: "auto_match",
    defaultLanguage: "en",
    fallbackLanguage: "en",
  });
  const [supportedLanguages, setSupportedLanguages] = useState<string[]>(["en", "es", "de", "fr"]);
  const [profileLoading, setProfileLoading] = useState(true);
  const [savingVoice, setSavingVoice] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<{ err: boolean; text: string } | null>(null);

  useEffect(() => {
    if (selected) {
      setEditPrompt(selected.customPrompt);
      setEditTone(selected.aiTone);
    }
  }, [selected?.id]);

  useEffect(() => {
    let active = true;
    crmFetch<{ profile?: BusinessReceptionistProfile }>("/api/receptionist/settings", {
      cache: "no-store",
    })
      .then((res) => {
        if (!active || !res.ok || !res.data?.profile) return;
        const p = res.data.profile;
        if (p.personalityConfig) {
          setPersonality((prev) => ({ ...prev, ...p.personalityConfig }));
        }
        if (Array.isArray(p.supportedLanguages) && p.supportedLanguages.length > 0) {
          setSupportedLanguages(p.supportedLanguages);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setProfileLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = () => {
    if (selected) {
      updatePrompt(selected.id, editPrompt, editTone);
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 1800);
    }
  };

  const handleSaveWorkspacePersonality = async () => {
    setSavingVoice(true);
    setVoiceFeedback(null);
    const res = await crmFetch<{ success: boolean }>("/api/receptionist/settings", {
      method: "PUT",
      body: JSON.stringify({
        personalityConfig: {
          ...personality,
          supportedLanguages,
        },
        supportedLanguages,
      }),
    });
    setSavingVoice(false);
    if (!res.ok) {
      setVoiceFeedback({ err: true, text: res.error || "Could not save AI personality settings." });
      return;
    }
    setVoiceFeedback({
      err: false,
      text: "Workspace AI personality and multilingual rules saved.",
    });
    setTimeout(() => setVoiceFeedback(null), 2800);
  };

  return (
    <div className="space-y-4 select-none">
      <div className={CONSOLE_PANEL}>
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className={cn(CONSOLE_SECTION_TITLE, "flex items-center gap-2")}>
            <Settings className="w-4 h-4 text-ink-muted" strokeWidth={1.65} />
            <span>Workspace AI personality &amp; languages</span>
          </h2>
          {profileLoading && <RefreshCw className="w-3.5 h-3.5 text-ink-muted animate-spin" />}
        </div>

        <PersonalityLanguageControls
          value={personality}
          supportedLanguages={supportedLanguages}
          onChange={(nextCfg, nextLangs) => {
            setPersonality(nextCfg);
            setSupportedLanguages(nextLangs);
          }}
          compact
        />

        {voiceFeedback && (
          <p
            role="status"
            className={cn(
              "mt-3 text-[11px] font-medium",
              voiceFeedback.err ? "text-state-error-ink" : "text-selected"
            )}
          >
            {voiceFeedback.text}
          </p>
        )}

        <button
          type="button"
          onClick={() => void handleSaveWorkspacePersonality()}
          disabled={savingVoice}
          className={cn(CONSOLE_BTN_PRIMARY, "mt-3 w-full py-2")}
        >
          <Check className="w-3.5 h-3.5" />
          <span>{savingVoice ? "Saving voice settings..." : "Save workspace voice & language"}</span>
        </button>
      </div>

      {selected ? (
        <div className={CONSOLE_PANEL}>
          <h2 className={cn(CONSOLE_SECTION_TITLE, "mb-3 flex items-center gap-2")}>
            <PenTool className="w-4 h-4 text-ink-muted" strokeWidth={1.65} />
            <span>Active simulation workflow override</span>
          </h2>

          <div className="space-y-3">
            <div className={cn(CONSOLE_SUBCARD, "flex items-center gap-3 p-3")}>
              <div className="w-8 h-8 rounded-lg bg-raised border border-divider flex items-center justify-center flex-shrink-0 text-ink-secondary">
                <Brain className="w-4 h-4" strokeWidth={1.65} />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-medium text-ink block truncate">{selected.name}</span>
                <span className="text-[11px] text-ink-muted block truncate mt-0.5">
                  {selected.channel} channel · Workflow tone preset
                </span>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {(["Friendly", "Professional", "Casual", "Urgent"] as const).map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => setEditTone(t)}
                  className={cn(
                    "text-xs font-medium py-2 rounded-lg border transition-colors cursor-pointer",
                    editTone === t
                      ? "bg-raised border-action-hover/35 text-ink"
                      : "bg-surface border-divider text-ink-muted hover:text-ink"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>

            <textarea
              value={editPrompt}
              onChange={(e) => setEditPrompt(e.target.value)}
              rows={4}
              className={cn(CONSOLE_INPUT, "w-full p-3 text-xs font-mono leading-relaxed resize-none select-text")}
              placeholder="Optional workflow instructions for this simulator channel..."
            />

            <button
              type="button"
              onClick={handleSave}
              className={cn(CONSOLE_BTN_PRIMARY, "w-full py-2")}
            >
              <Check className="w-3.5 h-3.5" />
              <span>{savedFlag ? "Saved" : "Apply workflow override"}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className={cn(CONSOLE_PANEL, "p-6 text-center text-xs text-ink-muted select-none")}>
          Your workspace personality &amp; multilingual settings above govern all AI channels directly.
        </div>
      )}
    </div>
  );
}
