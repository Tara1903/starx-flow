'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Globe,
  Instagram,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  Sparkles,
  Square,
  UserPlus,
} from 'lucide-react';
import { crmFetch } from '@/lib/crm/crmApi';
import { useOptionalWorkspaceContext } from '@/components/workspace/WorkspaceContextProvider';
import { IndustrySelector } from '@/components/industries/IndustrySelector';
import type { CrmPipeline, CrmSequence, LeadFinderCandidate } from '@/types/crm';
import {
  CONSOLE_BADGE_INFO,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BADGE_WARN,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_INPUT,
  CONSOLE_PANEL,
  CONSOLE_ROW,
} from '@/lib/consoleSurface';
import { cn } from '@/lib/utils';

interface CrmLeadFinderViewProps {
  results: LeadFinderCandidate[];
  loading: boolean;
  locationLabel: string | null;
  provider: string | null;
  error: string | null;
  workspaceId: string | null;
  pipelines: CrmPipeline[];
  sequences: CrmSequence[];
  onSearch: (params: {
    niche: string;
    city: string;
    country?: string;
    limit?: number;
    enrichWebsites?: boolean;
  }) => Promise<{ ok: boolean; error: string | null }>;
  onImport: (params: {
    candidates: LeadFinderCandidate[];
    pipelineId?: string;
    stageId?: string;
    defaultDealValue?: number;
    listName?: string;
    sequenceId?: string;
  }) => Promise<{ importedCount: number; skippedDuplicates: number; error: string | null }>;
}

interface FinderJob {
  id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';
  scheduled_for: string;
  last_error: string | null;
  payload?: { result?: { candidates: LeadFinderCandidate[]; locationLabel: string } };
}

const QUICK_NICHES = [
  'Hair Salon',
  'Dental Clinic',
  'Fitness Studio',
  'Digital Marketing Agency',
  'Real Estate Agency',
  'Restaurant',
];

export function CrmLeadFinderView({
  results: interactiveResults,
  loading,
  locationLabel: interactiveLocation,
  provider,
  error,
  workspaceId,
  pipelines,
  sequences,
  onSearch,
  onImport,
}: CrmLeadFinderViewProps) {
  const wsCtx = useOptionalWorkspaceContext();
  const currencyCode = wsCtx?.locale.currency || 'USD';
  const [niche, setNiche] = useState('Hair Salon');
  const [city, setCity] = useState('Berlin');
  const [country, setCountry] = useState('Germany');
  const [limit, setLimit] = useState(12);
  const [enrichWebsites, setEnrichWebsites] = useState(true);

  const [scheduledFor, setScheduledFor] = useState('');
  const [jobs, setJobs] = useState<FinderJob[]>([]);
  const [jobError, setJobError] = useState<string | null>(null);
  const [jobBusy, setJobBusy] = useState(false);
  const [backgroundResult, setBackgroundResult] = useState<FinderJob['payload']>();
  const results = backgroundResult?.result?.candidates ?? interactiveResults;
  const locationLabel = backgroundResult?.result?.locationLabel ?? interactiveLocation;

  const scopeHeaders: Record<string, string> = workspaceId ? { 'x-organization-id': workspaceId } : {};

  async function loadJobs(signal?: AbortSignal) {
    const result = await crmFetch<{ jobs: FinderJob[] }>('/api/crm/finder/search', { cache: 'no-store', signal, headers: scopeHeaders });
    if (signal?.aborted) return;
    if (!result.ok || !result.data) setJobError(result.error);
    else setJobs(result.data.jobs);
  }

  useEffect(() => {
    const jobRequest = new AbortController();
    if (workspaceId) void loadJobs(jobRequest.signal);
    return () => jobRequest.abort();
  }, [workspaceId]);

  async function scheduleSearch() {
    const scheduledAt = new Date(scheduledFor);
    if (!niche.trim() || !city.trim() || Number.isNaN(scheduledAt.getTime())) {
      setJobError('Enter a business niche, city, and scheduled time.');
      return;
    }
    setJobBusy(true);
    setJobError(null);
    const result = await crmFetch('/api/crm/finder/search', {
      method: 'POST',
      headers: scopeHeaders,
      idempotencyKey: crypto.randomUUID(),
      body: JSON.stringify({ niche, city, country, limit, enrichWebsites, scheduledFor: scheduledAt.toISOString() }),
    });
    if (result.ok) await loadJobs();
    else setJobError(result.error);
    setJobBusy(false);
  }

  async function loadJobResult(jobId: string) {
    const result = await crmFetch<{ jobs: FinderJob[] }>(`/api/crm/finder/search?job=${encodeURIComponent(jobId)}`, { cache: 'no-store', headers: scopeHeaders });
    const payload = result.data?.jobs[0]?.payload;
    if (!payload?.result) {
      setJobError(result.error || 'Search results are unavailable.');
      return;
    }
    setSelectedIds(new Set());
    setFeedback(null);
    setBackgroundResult(payload);
  }

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [defaultDealValue, setDefaultDealValue] = useState(950);
  const [targetSequenceId, setTargetSequenceId] = useState<string>('');
  const [importing, setImporting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const defaultPipeline = pipelines.find((p) => p.is_default) || pipelines[0];
  const firstStageId = defaultPipeline?.stages?.[0]?.id;

  const selectableResults = useMemo(() => results.filter((r) => !r.alreadyInCrm), [results]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !niche.trim() || !city.trim()) return;
    setFeedback(null);
    setSelectedIds(new Set());
    setBackgroundResult(undefined);
    await onSearch({
      niche: niche.trim(),
      city: city.trim(),
      country: country.trim(),
      limit,
      enrichWebsites,
    });
  };

  const toggleSelect = (externalId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(externalId)) next.delete(externalId);
      else next.add(externalId);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === selectableResults.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(selectableResults.map((r) => r.externalId)));
    }
  };

  const handleImportSelected = async () => {
    const picked = results.filter((r) => selectedIds.has(r.externalId));
    if (picked.length === 0) return;
    setImporting(true);
    setFeedback(null);

    try {
      const res = await onImport({
        candidates: picked,
        pipelineId: defaultPipeline?.id,
        stageId: firstStageId,
        defaultDealValue,
        listName: `${niche} in ${city}`,
        sequenceId: targetSequenceId || undefined,
      });

      if (res.error) {
        setFeedback(`Import failed: ${res.error}`);
      } else {
        setFeedback(
          `Imported ${res.importedCount} prospect${res.importedCount === 1 ? '' : 's'} into your pipeline` +
            (res.skippedDuplicates > 0 ? ` (${res.skippedDuplicates} already existed).` : '.')
        );
        setSelectedIds(new Set());
        const selected = new Set(picked.map((candidate) => candidate.externalId));
        setBackgroundResult((previous) => previous?.result ? ({
          result: { ...previous.result, candidates: previous.result.candidates.map(
            (candidate) => selected.has(candidate.externalId) ? { ...candidate, alreadyInCrm: true } : candidate,
          ) },
        }) : previous);
      }
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Search Bar Card */}
      <form onSubmit={handleSearch} className={cn(CONSOLE_PANEL, 'space-y-4')}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-medium text-ink">Open Lead Finder & Web Enrichment</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Find local businesses in OpenStreetMap and use their public websites to extract business details.
            </p>
          </div>
          {(provider || backgroundResult) && (
            <span className={CONSOLE_BADGE_INFO}>
              Source: OpenStreetMap
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4">
            <IndustrySelector
              label="Business niche / industry"
              value={niche}
              mode="niche"
              variant="console"
              compact
              onChange={(sel) => setNiche(sel.value)}
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs text-ink-secondary mb-1">City</label>
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Berlin"
              className={cn(CONSOLE_INPUT, 'w-full px-3 py-2 text-xs')}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs text-ink-secondary mb-1">Country</label>
            <input
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="Germany"
              className={cn(CONSOLE_INPUT, 'w-full px-3 py-2 text-xs')}
            />
          </div>
          <div className="md:col-span-1">
            <label className="block text-xs text-ink-secondary mb-1">Limit</label>
            <select
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
              className={cn(CONSOLE_INPUT, 'w-full px-2 py-2 text-xs cursor-pointer')}
            >
              <option value={8}>8</option>
              <option value={12}>12</option>
              <option value={20}>20</option>
            </select>
          </div>
          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={loading || !workspaceId}
              className={cn(CONSOLE_BTN_PRIMARY, 'w-full h-[34px]')}
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              <span>{loading ? 'Scanning...' : 'Find Leads'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_NICHES.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setNiche(preset)}
                className={cn(
                  'rounded-md px-2 py-1 text-[11px] border transition-colors cursor-pointer',
                  niche === preset
                    ? 'bg-raised border-action-hover/40 text-action-hover'
                    : 'bg-surface border-divider text-ink-secondary hover:text-ink'
                )}
              >
                {preset}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={enrichWebsites}
              onChange={(e) => setEnrichWebsites(e.target.checked)}
              className="rounded border-divider/20 bg-surface accent-action-hover"
            />
            <span>Crawl websites for public email & social links</span>
          </label>
        </div>
      </form>

      <section className={cn(CONSOLE_PANEL, 'space-y-3')} aria-label="Scheduled Lead Finder searches">
        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs text-ink-secondary">
            <span className="block">Run the search in the background</span>
            <input type="datetime-local" value={scheduledFor} onChange={(event) => setScheduledFor(event.target.value)}
              className={cn(CONSOLE_INPUT, 'px-3 py-2 text-xs')} />
          </label>
          <button type="button" className={CONSOLE_BTN_SECONDARY} onClick={() => void scheduleSearch()} disabled={jobBusy || !scheduledFor || !workspaceId}>
            Schedule search
          </button>
          <button type="button" className={CONSOLE_BTN_SECONDARY} onClick={() => { setJobError(null); void loadJobs(); }}>
            Refresh searches
          </button>
        </div>
        {jobError && <p role="alert" className="text-xs text-state-error-ink">{jobError}</p>}
        {jobs.length > 0 && <ul className="space-y-1 text-xs text-ink-secondary">
          {jobs.map((job) => <li key={job.id} className="flex flex-wrap items-center gap-2">
            <span>{new Date(job.scheduled_for).toLocaleString()} · {job.status}</span>
            {job.last_error && <span>{job.last_error}</span>}
            {job.status === 'completed' && <button type="button" className={CONSOLE_BTN_SECONDARY}
              onClick={() => { setJobError(null); void loadJobResult(job.id); }}>View results</button>}
          </li>)}
        </ul>}
      </section>

      {error && (
        <div role="alert" className="rounded-xl bg-state-error/10 border border-state-error/25 px-4 py-3 text-xs text-state-error-ink">
          {error}
        </div>
      )}

      {feedback && (
        <div className="rounded-xl bg-selected/12 border border-selected/25 px-4 py-3 text-xs text-selected">
          {feedback}
        </div>
      )}

      {backgroundResult?.result?.candidates.length === 0 && (
        <p role="status" className="text-xs text-ink-secondary">This scheduled search found no matching businesses.</p>
      )}

      {/* Results & Bulk Import Bar */}
      {results.length > 0 && (
        <div className={cn(CONSOLE_PANEL, 'p-0 overflow-hidden')}>
          <div className="px-4 py-3 border-b border-divider flex flex-wrap items-center justify-between gap-3 bg-canvas-alt">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={toggleSelectAll}
                className={CONSOLE_BTN_SECONDARY}
              >
                {selectedIds.size > 0 && selectedIds.size === selectableResults.length ? (
                  <CheckSquare className="w-3.5 h-3.5 text-action-hover" />
                ) : (
                  <Square className="w-3.5 h-3.5" />
                )}
                <span>Select new ({selectableResults.length})</span>
              </button>
              <span className="text-xs text-ink-secondary tabular-nums">
                {results.length} prospects found {locationLabel ? `near ${locationLabel.split(',')[0]}` : ''}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs text-ink-secondary">
                <span>Deal value ({currencyCode})</span>
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  value={defaultDealValue}
                  onChange={(e) => setDefaultDealValue(Number(e.target.value) || 0)}
                  className={cn(CONSOLE_INPUT, 'w-20 px-2 py-1 text-xs tabular-nums')}
                />
              </div>

              {sequences.length > 0 && (
                <select
                  aria-label="Enroll into outreach sequence"
                  value={targetSequenceId}
                  onChange={(e) => setTargetSequenceId(e.target.value)}
                  className={cn(CONSOLE_INPUT, 'px-2.5 py-1.5 text-xs max-w-[200px] cursor-pointer')}
                >
                  <option value="">Import only (no sequence)</option>
                  {sequences
                    .filter((s) => s.is_active)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        Auto-enroll: {s.name}
                      </option>
                    ))}
                </select>
              )}

              <button
                type="button"
                disabled={selectedIds.size === 0 || importing}
                onClick={handleImportSelected}
                className={CONSOLE_BTN_PRIMARY}
              >
                {importing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <UserPlus className="w-3.5 h-3.5" />
                )}
                <span>Import {selectedIds.size || ''} to Pipeline</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-divider">
            {results.map((c) => {
              const checked = selectedIds.has(c.externalId);
              return (
                <div
                  key={c.externalId}
                  className={cn(
                    CONSOLE_ROW,
                    'px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3'
                  )}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      disabled={c.alreadyInCrm}
                      onClick={() => toggleSelect(c.externalId)}
                      className="mt-0.5 text-ink-secondary hover:text-ink disabled:opacity-40 cursor-pointer"
                    >
                      {c.alreadyInCrm || checked ? (
                        <CheckSquare className="w-4 h-4 text-action-hover" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-ink">{c.name}</span>
                        <span
                          className={cn(
                            c.fitScore >= 70
                              ? CONSOLE_BADGE_LIVE
                              : c.fitScore >= 50
                                ? CONSOLE_BADGE_WARN
                                : CONSOLE_BADGE_MUTED
                          )}
                        >
                          <Sparkles className="w-3 h-3" />
                          Fit {c.fitScore}/100
                        </span>
                        {c.alreadyInCrm && <span className={CONSOLE_BADGE_INFO}>Already in CRM</span>}
                      </div>

                      {c.aiSummary && (
                        <p className="text-xs text-ink-secondary mt-1 line-clamp-2">{c.aiSummary}</p>
                      )}
                      {!!c.businessServices?.length && <p className="text-xs text-ink-secondary mt-1">{c.businessServices.join(', ')}</p>}
                      {c.enrichmentProvider === 'nvidia' && <p className="text-xs text-ink-secondary mt-1">NVIDIA enrichment</p>}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-[11px] text-ink-muted">
                        {c.address && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {c.address}
                          </span>
                        )}
                        {c.phone && (
                          <span className="inline-flex items-center gap-1 text-ink-secondary">
                            <Phone className="w-3 h-3 text-ink-muted" />
                            {c.phone}
                          </span>
                        )}
                        {c.email && (
                          <span className="inline-flex items-center gap-1 text-selected">
                            <Mail className="w-3 h-3" />
                            {c.email}
                          </span>
                        )}
                        {c.instagramHandle && (
                          <span className="inline-flex items-center gap-1 text-ink-secondary">
                            <Instagram className="w-3 h-3" />
                            {c.instagramHandle}
                          </span>
                        )}
                        {c.whatsappNumber && (
                          <span className="inline-flex items-center gap-1 text-ink-secondary">
                            <MessageCircle className="w-3 h-3" />
                            WA Ready
                          </span>
                        )}
                        {c.website && (
                          <a
                            href={c.website}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-ink-secondary hover:text-action-hover"
                          >
                            <Globe className="w-3 h-3" />
                            {c.website.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]}
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!loading && results.length === 0 && !error && (
        <div className={cn(CONSOLE_PANEL, 'py-12 text-center')}>
          <p className="text-sm font-medium text-ink">Search any city and business category</p>
          <p className="text-xs text-ink-muted mt-1 max-w-md mx-auto">
            Enter a niche (e.g. Dental Clinic, Beauty Salon, Agency) and a target city above to extract verified prospects and import them directly into your CRM pipeline.
          </p>
        </div>
      )}
    </div>
  );
}
