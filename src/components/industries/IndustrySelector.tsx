'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Building2,
  Car,
  Check,
  ChevronDown,
  Cpu,
  Dumbbell,
  Factory,
  Globe,
  GraduationCap,
  HeartHandshake,
  Hotel,
  Leaf,
  Loader2,
  Megaphone,
  Pencil,
  Plus,
  Scissors,
  Search,
  ShoppingBag,
  Sparkles,
  Stethoscope,
  Truck,
  Utensils,
  Wrench,
  X,
} from 'lucide-react';
import {
  INDUSTRY_CATEGORIES,
  INDUSTRY_CATEGORIES_BY_ID,
  INDUSTRY_REGISTRY,
  formatIndustryDisplayLabel,
  getIndustriesByCategory,
  searchIndustries,
} from '@/lib/industries';
import type { IndustryDefinition, WorkspaceCustomIndustryRecord } from '@/lib/industries/types';
import { crmFetch } from '@/lib/crm/crmApi';
import { CONSOLE_INPUT } from '@/lib/consoleSurface';
import { cn } from '@/lib/utils';
import { CustomIndustryModal } from './CustomIndustryModal';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Scissors,
  Stethoscope,
  Dumbbell,
  Car,
  GraduationCap,
  Utensils,
  ShoppingBag,
  Building2,
  Briefcase,
  Cpu,
  Hotel,
  Wrench,
  Sparkles,
  Factory,
  Truck,
  Leaf,
  Megaphone,
  HeartHandshake,
  Globe,
};

function IndustryIcon({ iconName, className }: { iconName?: string; className?: string }) {
  const Icon = (iconName && ICON_MAP[iconName]) || Briefcase;
  return <Icon className={className} />;
}

export interface IndustrySelectionResult {
  value: string;
  label: string;
  industryId: string;
  categoryId: string;
  categoryLabel: string;
  customIndustry?: WorkspaceCustomIndustryRecord | null;
}

export interface IndustrySelectorProps {
  id?: string;
  name?: string;
  label?: string;
  required?: boolean;
  value: string;
  selectedIndustryId?: string | null;
  onChange: (selection: IndustrySelectionResult) => void;
  mode?: 'workspace' | 'public' | 'niche';
  variant?: 'console' | 'spatial';
  placeholder?: string;
  disabled?: boolean;
  error?: string | null;
  className?: string;
  compact?: boolean;
}

export function IndustrySelector({
  id,
  name,
  label,
  required,
  value,
  selectedIndustryId,
  onChange,
  mode = 'workspace',
  variant = 'console',
  placeholder = 'Search or select your industry...',
  disabled = false,
  error = null,
  className,
  compact = false,
}: IndustrySelectorProps) {
  const generatedId = useId();
  const controlId = id || `industry-selector-${generatedId}`;
  const listboxId = `${controlId}-listbox`;

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [highlightedIdx, setHighlightedIdx] = useState<number>(0);

  const [customIndustries, setCustomIndustries] = useState<WorkspaceCustomIndustryRecord[]>([]);
  const [loadingCustom, setLoadingCustom] = useState(false);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [editingCustom, setEditingCustom] = useState<WorkspaceCustomIndustryRecord | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Load workspace-scoped custom business types once when in workspace mode
  useEffect(() => {
    if (mode !== 'workspace') return;
    let active = true;
    setLoadingCustom(true);
    crmFetch<{ success: boolean; customIndustries: WorkspaceCustomIndustryRecord[] }>(
      '/api/industries/custom',
      { cache: 'no-store' }
    )
      .then((res) => {
        if (active && res.ok && Array.isArray(res.data?.customIndustries)) {
          setCustomIndustries(res.data.customIndustries);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingCustom(false);
      });
    return () => {
      active = false;
    };
  }, [mode]);

  // Outside click / Escape closes popover
  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (customModalOpen) return;
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !customModalOpen) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, customModalOpen]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 10);
    }
  }, [isOpen]);

  const resolvedDisplay = useMemo(
    () => formatIndustryDisplayLabel(selectedIndustryId || value, customIndustries),
    [selectedIndustryId, value, customIndustries]
  );

  // Search across the entire registry (independent of active category filter unless user picks a category while not typing)
  const searchHits = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return [];
    return searchIndustries(q, { limit: 50 });
  }, [searchQuery]);

  const matchingCustom = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customIndustries;
    return customIndustries.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        (INDUSTRY_CATEGORIES_BY_ID[c.parentCategoryId]?.label || '').toLowerCase().includes(q)
    );
  }, [customIndustries, searchQuery]);

  const visiblePresetItems = useMemo(() => {
    if (searchQuery.trim()) {
      return searchHits.map((h) => ({
        industry: h.industry,
        category: h.category,
        matchReason: h.matchReason,
      }));
    }
    const list =
      activeCategoryId === 'all'
        ? INDUSTRY_REGISTRY
        : getIndustriesByCategory(activeCategoryId);
    return list.map((industry) => ({
      industry,
      category: INDUSTRY_CATEGORIES_BY_ID[industry.categoryId],
      matchReason: 'exact' as const,
    }));
  }, [searchQuery, searchHits, activeCategoryId]);

  // Flat navigable options list for keyboard navigation
  const flatOptions = useMemo(() => {
    const items: Array<
      | { kind: 'custom'; record: WorkspaceCustomIndustryRecord }
      | { kind: 'preset'; industry: IndustryDefinition; categoryLabel: string }
    > = [];
    for (const c of matchingCustom) {
      items.push({ kind: 'custom', record: c });
    }
    for (const p of visiblePresetItems) {
      items.push({ kind: 'preset', industry: p.industry, categoryLabel: p.category?.label || '' });
    }
    return items;
  }, [matchingCustom, visiblePresetItems]);

  useEffect(() => {
    setHighlightedIdx(0);
  }, [searchQuery, activeCategoryId, isOpen]);

  const selectPreset = (preset: IndustryDefinition) => {
    const cat = INDUSTRY_CATEGORIES_BY_ID[preset.categoryId];
    onChange({
      value: preset.label,
      label: preset.label,
      industryId: preset.id,
      categoryId: preset.categoryId,
      categoryLabel: cat?.label || 'Other',
      customIndustry: null,
    });
    setIsOpen(false);
    setSearchQuery('');
  };

  const selectCustomRecord = (record: WorkspaceCustomIndustryRecord) => {
    const cat = INDUSTRY_CATEGORIES_BY_ID[record.parentCategoryId];
    onChange({
      value: record.name,
      label: record.name,
      industryId: `custom:${record.id}`,
      categoryId: record.parentCategoryId,
      categoryLabel: cat?.label || 'Other',
      customIndustry: record,
    });
    setIsOpen(false);
    setSearchQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!disabled) setIsOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((prev) => (flatOptions.length === 0 ? 0 : (prev + 1) % flatOptions.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        flatOptions.length === 0 ? 0 : (prev - 1 + flatOptions.length) % flatOptions.length
      );
    } else if (e.key === 'Home') {
      e.preventDefault();
      setHighlightedIdx(0);
    } else if (e.key === 'End' && flatOptions.length > 0) {
      e.preventDefault();
      setHighlightedIdx(flatOptions.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = flatOptions[highlightedIdx];
      if (chosen) {
        if (chosen.kind === 'custom') selectCustomRecord(chosen.record);
        else selectPreset(chosen.industry);
      } else {
        setCustomModalOpen(true);
      }
    }
  };

  const isSpatial = variant === 'spatial';

  const triggerClass = isSpatial
    ? cn(
        'glass-input w-full rounded-xl px-3.5 text-left flex items-center justify-between gap-2 transition-colors',
        compact ? 'py-2 text-xs' : 'py-2.5 text-sm',
        disabled && 'opacity-60 cursor-not-allowed'
      )
    : cn(
        CONSOLE_INPUT,
        'w-full px-3 text-left flex items-center justify-between gap-2 cursor-pointer',
        compact ? 'py-1.5 text-xs' : 'py-2 text-xs',
        disabled && 'opacity-60 cursor-not-allowed'
      );

  const selectedIconName = useMemo(() => {
    if (resolvedDisplay.canonicalId) {
      const catId = INDUSTRY_REGISTRY.find((i) => i.id === resolvedDisplay.canonicalId)?.categoryId;
      return catId ? INDUSTRY_CATEGORIES_BY_ID[catId]?.icon : 'Briefcase';
    }
    return 'Sparkles';
  }, [resolvedDisplay.canonicalId]);

  const activeDescendantId =
    isOpen && flatOptions[highlightedIdx] ? `${listboxId}-opt-${highlightedIdx}` : undefined;

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      {label && (
        <label
          htmlFor={controlId}
          className={cn(
            'block mb-1.5 font-medium',
            isSpatial
              ? 'text-xs text-zinc-300'
              : 'text-xs text-ink-secondary'
          )}
        >
          {label} {required && <span className="text-emerald-400">*</span>}
        </label>
      )}

      {name && <input type="hidden" name={name} value={value} />}

      <button
        id={controlId}
        type="button"
        role="combobox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        aria-activedescendant={activeDescendantId}
        aria-invalid={Boolean(error)}
        disabled={disabled}
        onClick={() => !disabled && setIsOpen((v) => !v)}
        onKeyDown={handleKeyDown}
        className={triggerClass}
      >
        <span className="flex items-center gap-2 min-w-0 flex-1">
          <IndustryIcon
            iconName={selectedIconName}
            className={cn('w-4 h-4 shrink-0', isSpatial ? 'text-emerald-400' : 'text-action-hover')}
          />
          <span className={cn('truncate font-medium', value ? (isSpatial ? 'text-white' : 'text-ink') : 'opacity-60')}>
            {value ? resolvedDisplay.label : placeholder}
          </span>
          {value && (
            <span
              className={cn(
                'hidden sm:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] shrink-0 border',
                isSpatial
                  ? 'bg-white/[0.06] border-white/10 text-zinc-300'
                  : 'bg-raised border-divider text-ink-muted'
              )}
            >
              {resolvedDisplay.isCustom ? `Custom · ${resolvedDisplay.categoryLabel}` : resolvedDisplay.categoryLabel}
            </span>
          )}
        </span>
        <ChevronDown
          className={cn(
            'w-4 h-4 shrink-0 transition-transform',
            isOpen && 'rotate-180',
            isSpatial ? 'text-zinc-400' : 'text-ink-muted'
          )}
        />
      </button>

      {error && (
        <p role="alert" className="text-xs text-red-400 mt-1">
          {error}
        </p>
      )}

      {isOpen && (
        <div
          className={cn(
            'fixed sm:absolute inset-x-3 bottom-3 sm:inset-x-0 sm:bottom-auto sm:top-full sm:mt-1.5 z-[110] rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[75vh] sm:max-h-[420px] sm:min-w-[360px]',
            isSpatial
              ? 'bg-canvas-alt border-white/15 text-white'
              : 'bg-surface border-divider text-ink'
          )}
        >
          {/* Search Input Header */}
          <div
            className={cn(
              'p-2.5 border-b flex items-center gap-2',
              isSpatial ? 'border-white/10 bg-white/[0.02]' : 'border-divider bg-canvas-alt'
            )}
          >
            <Search className={cn('w-4 h-4 shrink-0 ml-1', isSpatial ? 'text-zinc-400' : 'text-ink-muted')} />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search industry, synonym, or keyword (e.g. dentist, garage, tuition)..."
              aria-label="Search industry or business subtype"
              className={cn(
                'flex-1 bg-transparent border-none outline-none text-xs py-1',
                isSpatial ? 'text-white placeholder:text-zinc-400' : 'text-ink placeholder:text-ink-muted'
              )}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear industry search"
                className="p-1 rounded hover:bg-white/10 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close industry selector"
              className="sm:hidden p-1 rounded hover:bg-white/10 opacity-75 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Category Filter Chips (when browsing without active search query) */}
          {!searchQuery.trim() && (
            <div
              className={cn(
                'px-2.5 py-2 border-b flex gap-1.5 overflow-x-auto no-scrollbar',
                isSpatial ? 'border-white/10' : 'border-divider'
              )}
            >
              <button
                type="button"
                onClick={() => setActiveCategoryId('all')}
                className={cn(
                  'px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap border cursor-pointer transition-colors',
                  activeCategoryId === 'all'
                    ? isSpatial
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                      : 'bg-raised border-action-hover/50 text-ink'
                    : isSpatial
                      ? 'border-white/10 text-zinc-400 hover:text-white'
                      : 'border-divider text-ink-muted hover:text-ink'
                )}
              >
                All Categories ({INDUSTRY_CATEGORIES.length})
              </button>
              {INDUSTRY_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategoryId(cat.id)}
                  className={cn(
                    'px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap border cursor-pointer transition-colors',
                    activeCategoryId === cat.id
                      ? isSpatial
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                        : 'bg-raised border-action-hover/50 text-ink'
                      : isSpatial
                        ? 'border-white/10 text-zinc-400 hover:text-white'
                        : 'border-divider text-ink-muted hover:text-ink'
                  )}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          )}

          {/* Results List */}
          <div id={listboxId} role="listbox" className="flex-1 overflow-y-auto p-2 space-y-2 console-scroll">
            {loadingCustom && mode === 'workspace' && customIndustries.length === 0 && (
              <div className="flex items-center gap-2 px-2 py-1.5 text-[11px] opacity-70">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>Loading workspace custom business types...</span>
              </div>
            )}

            {/* Workspace Custom Business Types */}
            {matchingCustom.length > 0 && (
              <div className="space-y-1">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider opacity-65 flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-emerald-400" />
                  <span>Your Custom Business Types</span>
                </div>
                {matchingCustom.map((custom, idx) => {
                  const isSelected =
                    selectedIndustryId === `custom:${custom.id}` ||
                    value.toLowerCase() === custom.name.toLowerCase();
                  const isHighlighted = highlightedIdx === idx;
                  const parentCat = INDUSTRY_CATEGORIES_BY_ID[custom.parentCategoryId];
                  return (
                    <div
                      key={custom.id}
                      id={`${listboxId}-opt-${idx}`}
                      role="option"
                      aria-selected={isSelected}
                      className={cn(
                        'w-full rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 text-xs transition-colors',
                        isHighlighted
                          ? isSpatial
                            ? 'bg-white/10'
                            : 'bg-raised'
                          : isSpatial
                            ? 'hover:bg-white/[0.06]'
                            : 'hover:bg-raised/70'
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => selectCustomRecord(custom)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <span className="font-medium block truncate">{custom.name}</span>
                          <span className="text-[10px] opacity-65 block truncate">
                            Custom · {parentCat?.label || 'Other'}
                          </span>
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        {isSelected && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingCustom(custom);
                            setCustomModalOpen(true);
                          }}
                          aria-label={`Edit ${custom.name}`}
                          className="p-1 rounded hover:bg-white/10 opacity-70 hover:opacity-100 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Empty Search Result */}
            {flatOptions.length === 0 && (
              <div className="py-6 px-4 text-center space-y-2">
                <p className="text-xs font-medium">
                  No preset industry found for &ldquo;{searchQuery}&rdquo;
                </p>
                <p className="text-[11px] opacity-70">
                  Try another keyword or add your unique business type below.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCustom(null);
                    setCustomModalOpen(true);
                  }}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer',
                    isSpatial
                      ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300'
                      : 'bg-raised border border-action-hover/40 text-ink'
                  )}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add &ldquo;{searchQuery.trim()}&rdquo; as custom type</span>
                </button>
              </div>
            )}

            {/* Grouped Preset List OR Flat Search Hits */}
            {searchQuery.trim() ? (
              <div className="space-y-1">
                {visiblePresetItems.length > 0 && (
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider opacity-65">
                    Matching Industries ({visiblePresetItems.length})
                  </div>
                )}
                {visiblePresetItems.map(({ industry, category }, localIdx) => {
                  const flatIdx = matchingCustom.length + localIdx;
                  const isSelected =
                    selectedIndustryId === industry.id ||
                    resolvedDisplay.canonicalId === industry.id;
                  const isHighlighted = highlightedIdx === flatIdx;
                  return (
                    <button
                      key={industry.id}
                      id={`${listboxId}-opt-${flatIdx}`}
                      role="option"
                      aria-selected={isSelected}
                      type="button"
                      onClick={() => selectPreset(industry)}
                      className={cn(
                        'w-full rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 text-xs text-left cursor-pointer transition-colors',
                        isHighlighted
                          ? isSpatial
                            ? 'bg-white/10'
                            : 'bg-raised'
                          : isSpatial
                            ? 'hover:bg-white/[0.06]'
                            : 'hover:bg-raised/70'
                      )}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <IndustryIcon
                          iconName={category?.icon}
                          className={cn('w-3.5 h-3.5 shrink-0', isSpatial ? 'text-emerald-400' : 'text-action-hover')}
                        />
                        <span className="min-w-0">
                          <span className="font-medium block truncate">{industry.label}</span>
                          <span className="text-[10px] opacity-65 block truncate">
                            {category?.label}
                          </span>
                        </span>
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            ) : (
              INDUSTRY_CATEGORIES.filter(
                (cat) => activeCategoryId === 'all' || cat.id === activeCategoryId
              ).map((cat) => {
                const groupItems = getIndustriesByCategory(cat.id);
                return (
                  <div key={cat.id} className="space-y-1">
                    <div className="px-2 pt-1.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider opacity-65 flex items-center gap-1.5 sticky top-0 backdrop-blur-sm">
                      <IndustryIcon iconName={cat.icon} className="w-3 h-3 text-emerald-400" />
                      <span>{cat.label}</span>
                      <span className="opacity-60">({groupItems.length})</span>
                    </div>
                    <div className="grid grid-cols-1 gap-0.5">
                      {groupItems.map((industry) => {
                        const flatIdx = flatOptions.findIndex(
                          (o) => o.kind === 'preset' && o.industry.id === industry.id
                        );
                        const isSelected =
                          selectedIndustryId === industry.id ||
                          resolvedDisplay.canonicalId === industry.id;
                        const isHighlighted = flatIdx >= 0 && highlightedIdx === flatIdx;
                        return (
                          <button
                            key={industry.id}
                            id={flatIdx >= 0 ? `${listboxId}-opt-${flatIdx}` : undefined}
                            role="option"
                            aria-selected={isSelected}
                            type="button"
                            onClick={() => selectPreset(industry)}
                            className={cn(
                              'w-full rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs text-left cursor-pointer transition-colors',
                              isHighlighted
                                ? isSpatial
                                  ? 'bg-white/10'
                                  : 'bg-raised'
                                : isSpatial
                                  ? 'hover:bg-white/[0.06]'
                                  : 'hover:bg-raised/70'
                            )}
                          >
                            <span className="truncate font-medium">{industry.label}</span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Mandatory Always-Visible Custom Business Footer CTA */}
          <div
            className={cn(
              'p-2.5 border-t',
              isSpatial ? 'border-white/10 bg-white/[0.03]' : 'border-divider bg-canvas-alt'
            )}
          >
            <button
              type="button"
              onClick={() => {
                setEditingCustom(null);
                setCustomModalOpen(true);
              }}
              className={cn(
                'w-full rounded-xl px-3 py-2 text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer border',
                isSpatial
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                  : 'border-action-hover/35 bg-surface text-ink hover:bg-raised'
              )}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Can&apos;t find your business? Add your own business type.</span>
            </button>
          </div>
        </div>
      )}

      <CustomIndustryModal
        open={customModalOpen}
        mode={mode}
        variant={variant}
        initialName={editingCustom ? editingCustom.name : searchQuery.trim()}
        editingCustom={editingCustom}
        workspaceCustomIndustries={customIndustries}
        onClose={() => {
          setCustomModalOpen(false);
          setEditingCustom(null);
        }}
        onPickSuggestedPreset={(preset) => {
          selectPreset(preset);
        }}
        onSelectPublicCustom={(customName, categoryId) => {
          const cat = INDUSTRY_CATEGORIES_BY_ID[categoryId];
          onChange({
            value: customName,
            label: customName,
            industryId: 'custom-industry',
            categoryId,
            categoryLabel: cat?.label || 'Other',
            customIndustry: null,
          });
          setIsOpen(false);
          setSearchQuery('');
        }}
        onSavedWorkspaceCustom={(savedRecord) => {
          setCustomIndustries((prev) => {
            const exists = prev.some((c) => c.id === savedRecord.id);
            return exists ? prev.map((c) => (c.id === savedRecord.id ? savedRecord : c)) : [savedRecord, ...prev];
          });
          selectCustomRecord(savedRecord);
        }}
      />
    </div>
  );
}
