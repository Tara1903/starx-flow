"use client";

import React, { useMemo, useState } from "react";
import { Globe, MessageSquareText, Search, Sparkles, X } from "lucide-react";
import {
  ADDRESS_PREFERENCE_OPTIONS,
  EMOJI_USAGE_OPTIONS,
  GREETING_STYLE_OPTIONS,
  MULTILINGUAL_MODE_OPTIONS,
  PERSONALITY_TONE_OPTIONS,
  RESPONSE_LENGTH_OPTIONS,
  SUPPORTED_AI_LANGUAGES,
  TERMINOLOGY_LEVEL_OPTIONS,
  getLanguageLabel,
  searchSupportedLanguages,
  type AIPersonalityConfig,
} from "../../lib/ai/personality";
import {
  CONSOLE_BADGE_INFO,
  CONSOLE_INPUT,
  CONSOLE_SUBCARD,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";

interface PersonalityLanguageControlsProps {
  value: AIPersonalityConfig;
  supportedLanguages: string[];
  onChange: (nextConfig: AIPersonalityConfig, nextLanguages: string[]) => void;
  compact?: boolean;
  allowInheritToggle?: boolean;
  inheritFromWorkspace?: boolean;
  onInheritToggle?: (inherit: boolean) => void;
}

export function PersonalityLanguageControls({
  value,
  supportedLanguages,
  onChange,
  compact = false,
  allowInheritToggle = false,
  inheritFromWorkspace = false,
  onInheritToggle,
}: PersonalityLanguageControlsProps) {
  const [langSearch, setLangSearch] = useState("");
  const [showLangPicker, setShowLangPicker] = useState(false);

  const filteredLanguages = useMemo(
    () => searchSupportedLanguages(langSearch).slice(0, 18),
    [langSearch]
  );

  const patch = (partial: Partial<AIPersonalityConfig>, nextLangs?: string[]) => {
    const langs = nextLangs ?? supportedLanguages;
    onChange(
      {
        ...value,
        ...partial,
        supportedLanguages: langs,
      },
      langs
    );
  };

  const toggleLanguage = (code: string) => {
    const exists = supportedLanguages.includes(code);
    const next = exists
      ? supportedLanguages.filter((c) => c !== code)
      : [...supportedLanguages, code];
    const safeLangs = next.length > 0 ? next : ["en"];
    patch(
      {
        defaultLanguage: safeLangs.includes(value.defaultLanguage || "en")
          ? value.defaultLanguage
          : safeLangs[0],
      },
      safeLangs
    );
  };

  return (
    <div className="space-y-4">
      {allowInheritToggle && onInheritToggle && (
        <label className="flex items-center justify-between gap-3 rounded-xl border border-divider bg-surface px-3.5 py-2.5 text-xs text-ink cursor-pointer">
          <div>
            <p className="font-medium text-ink">Use workspace personality &amp; language defaults</p>
            <p className="text-[11px] text-ink-muted">
              Disable to set specialized tone, style, or language overrides just for this agent.
            </p>
          </div>
          <input
            type="checkbox"
            checked={inheritFromWorkspace}
            onChange={(e) => onInheritToggle(e.target.checked)}
            className="accent-action-hover shrink-0"
          />
        </label>
      )}

      {(!allowInheritToggle || !inheritFromWorkspace) && (
        <>
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-ink">
              <Sparkles className="w-3.5 h-3.5 text-action-hover" />
              <span>AI Personality &amp; Brand Voice</span>
            </div>

            <div>
              <label className="block text-[11px] text-ink-muted mb-1.5">Response tone</label>
              <div className={cn("grid gap-1.5", compact ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-4")}>
                {PERSONALITY_TONE_OPTIONS.map((opt) => {
                  const active = (value.tone || "professional") === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => patch({ tone: opt.value })}
                      title={opt.description}
                      className={cn(
                        "px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer",
                        active
                          ? "bg-selected/12 border-selected/35 text-ink"
                          : "bg-surface border-divider text-ink-secondary hover:bg-raised"
                      )}
                    >
                      <span className="block text-xs font-medium truncate">{opt.label}</span>
                      {!compact && (
                        <span className="block text-[10px] text-ink-muted truncate mt-0.5">
                          {opt.description}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] text-ink-muted mb-1">Response length</label>
                <select
                  value={value.responseLength || "balanced"}
                  onChange={(e) => patch({ responseLength: e.target.value as any })}
                  className={cn(CONSOLE_INPUT, "w-full px-2.5 py-2 text-xs cursor-pointer")}
                >
                  {RESPONSE_LENGTH_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-ink-muted mb-1">Emoji usage</label>
                <select
                  value={value.emojiUsage || "minimal"}
                  onChange={(e) => patch({ emojiUsage: e.target.value as any })}
                  className={cn(CONSOLE_INPUT, "w-full px-2.5 py-2 text-xs cursor-pointer")}
                >
                  {EMOJI_USAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-ink-muted mb-1">Greeting style</label>
                <select
                  value={value.greetingStyle || "warm"}
                  onChange={(e) => patch({ greetingStyle: e.target.value as any })}
                  className={cn(CONSOLE_INPUT, "w-full px-2.5 py-2 text-xs cursor-pointer")}
                >
                  {GREETING_STYLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-ink-muted mb-1">Terminology level</label>
                <select
                  value={value.terminologyLevel || "balanced"}
                  onChange={(e) => patch({ terminologyLevel: e.target.value as any })}
                  className={cn(CONSOLE_INPUT, "w-full px-2.5 py-2 text-xs cursor-pointer")}
                >
                  {TERMINOLOGY_LEVEL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-ink-muted mb-1">Customer addressing</label>
                <select
                  value={value.addressPreference || "neutral"}
                  onChange={(e) => patch({ addressPreference: e.target.value as any })}
                  className={cn(CONSOLE_INPUT, "w-full px-2.5 py-2 text-xs cursor-pointer")}
                >
                  {ADDRESS_PREFERENCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-ink-muted mb-1">
                  Preferred greeting (optional)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={value.preferredGreeting || ""}
                  onChange={(e) => patch({ preferredGreeting: e.target.value })}
                  placeholder="e.g. Welcome to BrightSmile! How can we help?"
                  className={cn(CONSOLE_INPUT, "w-full px-3 py-2 text-xs")}
                />
              </div>
              <div>
                <label className="block text-[11px] text-ink-muted mb-1">
                  Preferred closing / sign-off (optional)
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={value.closingStyle || ""}
                  onChange={(e) => patch({ closingStyle: e.target.value })}
                  placeholder="e.g. Always happy to help you schedule."
                  className={cn(CONSOLE_INPUT, "w-full px-3 py-2 text-xs")}
                />
              </div>
            </div>

            {!compact && (
              <div>
                <label className="block text-[11px] text-ink-muted mb-1 flex items-center gap-1.5">
                  <MessageSquareText className="w-3 h-3" />
                  <span>Brand voice guidance (optional)</span>
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={value.brandVoiceNotes || ""}
                  onChange={(e) => patch({ brandVoiceNotes: e.target.value })}
                  placeholder="Describe signature phrases, hospitality etiquette, or tone boundaries..."
                  className={cn(CONSOLE_INPUT, "w-full p-2.5 text-xs resize-none")}
                />
              </div>
            )}
          </div>

          <div className={cn(CONSOLE_SUBCARD, "p-3.5 space-y-3")}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-ink">
                <Globe className="w-3.5 h-3.5 text-action-hover" />
                <span>Multilingual Policy</span>
              </div>
              <span className={CONSOLE_BADGE_INFO}>{supportedLanguages.length} languages</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-ink-muted mb-1">Language behavior</label>
                <select
                  value={value.multilingualMode || "auto_match"}
                  onChange={(e) => patch({ multilingualMode: e.target.value as any })}
                  className={cn(CONSOLE_INPUT, "w-full px-2.5 py-2 text-xs cursor-pointer")}
                >
                  {MULTILINGUAL_MODE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-ink-muted mb-1">
                  {value.multilingualMode === "fixed" ? "Fixed language" : "Fallback language"}
                </label>
                <select
                  value={
                    value.multilingualMode === "fixed"
                      ? value.defaultLanguage || "en"
                      : value.fallbackLanguage || value.defaultLanguage || "en"
                  }
                  onChange={(e) =>
                    value.multilingualMode === "fixed"
                      ? patch({ defaultLanguage: e.target.value })
                      : patch({ fallbackLanguage: e.target.value })
                  }
                  className={cn(CONSOLE_INPUT, "w-full px-2.5 py-2 text-xs cursor-pointer")}
                >
                  {SUPPORTED_AI_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} ({l.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {supportedLanguages.map((code) => (
                  <span
                    key={code}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface border border-divider text-[11px] text-ink"
                  >
                    <span>{getLanguageLabel(code)}</span>
                    <span className="text-ink-muted font-mono uppercase">{code}</span>
                    {supportedLanguages.length > 1 && (
                      <button
                        type="button"
                        onClick={() => toggleLanguage(code)}
                        aria-label={`Remove ${getLanguageLabel(code)}`}
                        className="text-ink-muted hover:text-ink cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
                <button
                  type="button"
                  onClick={() => setShowLangPicker((s) => !s)}
                  className="text-[11px] font-medium text-action-hover hover:underline cursor-pointer px-1.5 py-0.5"
                >
                  {showLangPicker ? "Hide language list" : "+ Add / choose languages"}
                </button>
              </div>

              {showLangPicker && (
                <div className="rounded-xl border border-divider bg-canvas p-2.5 space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={langSearch}
                      onChange={(e) => setLangSearch(e.target.value)}
                      placeholder="Search language or code (e.g. Spanish, Hindi, de, ar)..."
                      className={cn(CONSOLE_INPUT, "w-full pl-8 pr-3 py-1.5 text-xs")}
                    />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-36 overflow-y-auto console-scroll">
                    {filteredLanguages.map((lang) => {
                      const active = supportedLanguages.includes(lang.code);
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => toggleLanguage(lang.code)}
                          className={cn(
                            "flex items-center justify-between px-2 py-1.5 rounded-lg border text-[11px] text-left cursor-pointer transition-colors",
                            active
                              ? "bg-selected/12 border-selected/35 text-ink font-medium"
                              : "bg-surface border-divider text-ink-secondary hover:bg-raised"
                          )}
                        >
                          <span className="truncate">{lang.label}</span>
                          <span className="text-[10px] text-ink-muted font-mono uppercase ml-1">
                            {lang.code}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
