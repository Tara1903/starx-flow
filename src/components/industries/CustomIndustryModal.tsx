'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Check, Loader2, Plus, Sparkles, X } from 'lucide-react';
import {
  INDUSTRY_CATEGORIES,
  findPotentialIndustryMatches,
  inferParentCategoryId,
} from '@/lib/industries';
import type { IndustryDefinition, WorkspaceCustomIndustryRecord } from '@/lib/industries/types';
import { crmFetch } from '@/lib/crm/crmApi';
import {
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_INPUT,
} from '@/lib/consoleSurface';
import { cn } from '@/lib/utils';

interface CustomIndustryModalProps {
  open: boolean;
  mode: 'workspace' | 'public' | 'niche';
  variant: 'console' | 'spatial';
  initialName?: string;
  editingCustom?: WorkspaceCustomIndustryRecord | null;
  workspaceCustomIndustries: WorkspaceCustomIndustryRecord[];
  onClose: () => void;
  onSelectPublicCustom: (name: string, categoryId: string, description: string) => void;
  onSavedWorkspaceCustom: (
    record: WorkspaceCustomIndustryRecord,
    meta?: { aiDraftGenerated?: boolean }
  ) => void;
  onPickSuggestedPreset: (preset: IndustryDefinition) => void;
}

export function CustomIndustryModal({
  open,
  mode,
  variant,
  initialName = '',
  editingCustom = null,
  workspaceCustomIndustries,
  onClose,
  onSelectPublicCustom,
  onSavedWorkspaceCustom,
  onPickSuggestedPreset,
}: CustomIndustryModalProps) {
  const [name, setName] = useState(initialName);
  const [parentCategoryId, setParentCategoryId] = useState('other');
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [mainProductsServices, setMainProductsServices] = useState('');
  const [typicalCustomerRequirements, setTypicalCustomerRequirements] = useState('');
  const [generateAiDraft, setGenerateAiDraft] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingCustom) {
      setName(editingCustom.name);
      setParentCategoryId(editingCustom.parentCategoryId || 'other');
      setCategoryTouched(true);
      setDescription(editingCustom.description || '');
      setMainProductsServices(editingCustom.mainProductsServices || '');
      setTypicalCustomerRequirements(editingCustom.typicalCustomerRequirements || '');
      setGenerateAiDraft(false);
    } else {
      setName(initialName);
      setParentCategoryId(initialName ? inferParentCategoryId(initialName) : 'other');
      setCategoryTouched(false);
      setDescription('');
      setMainProductsServices('');
      setTypicalCustomerRequirements('');
      setGenerateAiDraft(false);
    }
    setError(null);
  }, [open, editingCustom, initialName]);

  useEffect(() => {
    if (!open || editingCustom || categoryTouched) return;
    const text = `${name} ${description}`.trim();
    if (text.length >= 3) {
      setParentCategoryId(inferParentCategoryId(text));
    }
  }, [name, description, open, editingCustom, categoryTouched]);

  const matchHints = useMemo(() => {
    if (!name.trim() || editingCustom) {
      return { exactCustomDuplicate: null, similarPresets: [] as IndustryDefinition[] };
    }
    return findPotentialIndustryMatches(name, workspaceCustomIndustries);
  }, [name, workspaceCustomIndustries, editingCustom]);

  if (!open) return null;

  const isSpatial = variant === 'spatial';
  const inputCls = isSpatial
    ? 'glass-input w-full rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-400'
    : cn(CONSOLE_INPUT, 'w-full px-3 py-2 text-xs');

  const handleSubmit = async () => {
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setError('Please enter a business type name (at least 2 characters).');
      return;
    }

    if (mode !== 'workspace') {
      onSelectPublicCustom(cleanName, parentCategoryId, description.trim());
      onClose();
      return;
    }

    setSaving(true);
    setError(null);

    if (editingCustom) {
      const res = await crmFetch<{ success: boolean; customIndustry: WorkspaceCustomIndustryRecord }>(
        `/api/industries/custom/${encodeURIComponent(editingCustom.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: cleanName,
            parentCategoryId,
            description: description.trim(),
            mainProductsServices: mainProductsServices.trim(),
            typicalCustomerRequirements: typicalCustomerRequirements.trim(),
          }),
        }
      );
      setSaving(false);
      if (!res.ok || !res.data?.customIndustry) {
        setError(res.error || 'Could not update custom business type.');
        return;
      }
      onSavedWorkspaceCustom(res.data.customIndustry);
      onClose();
      return;
    }

    const res = await crmFetch<{
      success: boolean;
      customIndustry?: WorkspaceCustomIndustryRecord;
      aiDraftGenerated?: boolean;
    }>('/api/industries/custom', {
      method: 'POST',
      body: JSON.stringify({
        name: cleanName,
        parentCategoryId,
        description: description.trim(),
        mainProductsServices: mainProductsServices.trim(),
        typicalCustomerRequirements: typicalCustomerRequirements.trim(),
        generateAiDraft,
        applyToWorkspace: true,
      }),
    });

    setSaving(false);
    if (!res.ok || !res.data?.customIndustry) {
      setError(res.error || 'Unable to save custom business type.');
      return;
    }

    onSavedWorkspaceCustom(res.data.customIndustry, { aiDraftGenerated: res.data.aiDraftGenerated });
    onClose();
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-industry-modal-title"
    >
      <div
        className={cn(
          'w-full max-w-lg rounded-2xl border p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto',
          isSpatial
            ? 'bg-canvas-alt border-white/15 text-white'
            : 'bg-surface border-divider text-ink'
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="custom-industry-modal-title" className="text-sm sm:text-base font-semibold">
              {editingCustom ? 'Edit custom business type' : 'Add your own business type'}
            </h3>
            <p className={cn('text-xs mt-0.5', isSpatial ? 'text-zinc-400' : 'text-ink-muted')}>
              {mode === 'workspace'
                ? 'Saved privately inside your workspace only and used to tailor your AI defaults.'
                : 'Describe your unique business type for this inquiry.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close custom business modal"
            className={cn(
              'p-1.5 rounded-lg transition-colors cursor-pointer',
              isSpatial ? 'text-zinc-400 hover:text-white hover:bg-white/10' : 'text-ink-muted hover:text-ink hover:bg-raised'
            )}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3.5">
          <div>
            <label className={cn('block text-xs font-medium mb-1', isSpatial ? 'text-zinc-300' : 'text-ink-secondary')}>
              Business type name <span className="text-emerald-400">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Watch Restoration Workshop, Pet Bakery, Drone Surveying"
              required
              maxLength={80}
              className={inputCls}
            />
          </div>

          {matchHints.exactCustomDuplicate && (
            <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-xs text-amber-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <span>
                Your workspace already has a custom business type named{' '}
                <strong>{matchHints.exactCustomDuplicate.name}</strong>.
              </span>
            </div>
          )}

          {matchHints.similarPresets.length > 0 && (
            <div
              className={cn(
                'rounded-lg border p-2.5 text-xs space-y-1.5',
                isSpatial ? 'border-emerald-500/25 bg-emerald-500/5 text-zinc-300' : 'border-divider bg-raised text-ink-secondary'
              )}
            >
              <span className="block text-[11px] font-medium">
                Existing presets you can use right away (or continue creating your own):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {matchHints.similarPresets.slice(0, 3).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onPickSuggestedPreset(preset);
                      onClose();
                    }}
                    className={cn(
                      'px-2 py-1 rounded-md text-[11px] border transition-colors cursor-pointer',
                      isSpatial
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                        : 'border-divider bg-surface text-ink hover:border-action-hover/50'
                    )}
                  >
                    Use “{preset.label}”
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className={cn('block text-xs font-medium mb-1', isSpatial ? 'text-zinc-300' : 'text-ink-secondary')}>
              Parent industry category
            </label>
            <select
              value={parentCategoryId}
              onChange={(e) => {
                setParentCategoryId(e.target.value);
                setCategoryTouched(true);
              }}
              className={cn(inputCls, 'cursor-pointer')}
            >
              {INDUSTRY_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id} className={isSpatial ? 'bg-canvas-alt text-white' : undefined}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={cn('block text-xs font-medium mb-1', isSpatial ? 'text-zinc-300' : 'text-ink-secondary')}>
              Brief business description <span className="opacity-65">(optional)</span>
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly describe what your business does and who you serve..."
              maxLength={500}
              className={cn(inputCls, 'resize-none')}
            />
          </div>

          {mode === 'workspace' && (
            <>
              <div>
                <label className={cn('block text-xs font-medium mb-1', isSpatial ? 'text-zinc-300' : 'text-ink-secondary')}>
                  Main products or services <span className="opacity-65">(optional)</span>
                </label>
                <input
                  type="text"
                  value={mainProductsServices}
                  onChange={(e) => setMainProductsServices(e.target.value)}
                  placeholder="e.g. Movement overhaul, vintage crystal polish, pressure testing"
                  maxLength={500}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={cn('block text-xs font-medium mb-1', isSpatial ? 'text-zinc-300' : 'text-ink-secondary')}>
                  Typical customer requirements <span className="opacity-65">(optional)</span>
                </label>
                <input
                  type="text"
                  value={typicalCustomerRequirements}
                  onChange={(e) => setTypicalCustomerRequirements(e.target.value)}
                  placeholder="e.g. Watch brand/model, turnaround estimate, insured drop-off"
                  maxLength={500}
                  className={inputCls}
                />
              </div>

              {!editingCustom && (
                <label
                  className={cn(
                    'flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer text-xs',
                    isSpatial ? 'border-white/10 bg-white/[0.02] text-zinc-300' : 'border-divider bg-raised text-ink-secondary'
                  )}
                >
                  <input
                    type="checkbox"
                    checked={generateAiDraft}
                    onChange={(e) => setGenerateAiDraft(e.target.checked)}
                    className="mt-0.5 accent-emerald-500"
                  />
                  <span>
                    <span className="font-medium flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                      Generate optional starter AI industry profile
                    </span>
                    <span className="block text-[11px] opacity-75 mt-0.5">
                      Creates editable industry terminology &amp; test questions when an AI provider is available, with automatic template fallback otherwise.
                    </span>
                  </span>
                </label>
              )}
            </>
          )}

          {error && (
            <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className={
                isSpatial
                  ? 'px-4 py-2 rounded-xl border border-white/15 text-xs text-zinc-300 hover:bg-white/5 cursor-pointer'
                  : CONSOLE_BTN_SECONDARY
              }
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={saving || Boolean(matchHints.exactCustomDuplicate)}
              className={cn(
                isSpatial
                  ? 'spatial-btn-primary px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50'
                  : cn(CONSOLE_BTN_PRIMARY, 'px-4 py-2'),
                'cursor-pointer'
              )}
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : editingCustom ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>{saving ? 'Saving...' : editingCustom ? 'Save Changes' : 'Save & Select'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
