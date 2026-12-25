'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ContextualQuotaBanner } from '../../components/commercial/ContextualQuotaBanner';
import {
  BarChart3,
  Briefcase,
  Building2,
  Download,
  ExternalLink,
  Instagram,
  Kanban,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Workflow,
  Globe,
  Bookmark,
  Clock,
  GitMerge,
  X,
} from 'lucide-react';
import { useCrmStore, type CrmWorkspaceTab } from '@/store/crmStore';
import { useAuthStore } from '@/store/authStore';
import { useAdminStore } from '@/store/adminStore';
import type { Lead } from '@/types/database';
import { computeStaleLeadStatus } from '@/lib/crm/staleLead';
import type { WorkspaceDuplicateCluster } from '@/lib/crm/identityResolver';
import { GlassModal } from '@/components/ui/GlassModal';
import { IndustrySelector } from '@/components/industries/IndustrySelector';
import { INDUSTRY_CATEGORIES, resolveCanonicalIndustry } from '@/lib/industries';
import { CrmPipelineBoard } from '@/components/crm/CrmPipelineBoard';
import { CrmLeadFinderView } from '@/components/crm/CrmLeadFinderView';
import { CrmSequencesView } from '@/components/crm/CrmSequencesView';
import { CrmAnalyticsView } from '@/components/crm/CrmAnalyticsView';
import { CrmLeadDrawer } from '@/components/crm/CrmLeadDrawer';
import {
  CONSOLE_BADGE_INFO,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BADGE_WARN,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_HEADING,
  CONSOLE_INPUT,
  CONSOLE_PANEL,
  CONSOLE_PANEL_FLUSH,
  CONSOLE_ROW,
  CONSOLE_SUBCARD,
} from '@/lib/consoleSurface';
import { cn } from '@/lib/utils';
import { crmFetch, resolveClientOrganizationId } from '@/lib/crm/crmApi';
import { useOptionalWorkspaceContext } from '@/components/workspace/WorkspaceContextProvider';

interface SavedFilterView {
  id: string;
  name: string;
  scope: 'personal' | 'shared';
  createdBy: string;
  filterConfig: {
    search?: string;
    status?: string;
    source?: string;
    ownerId?: string;
    segment?: string;
    industryCategory?: string;
    staleMode?: string;
  };
}

const STATUS_BADGE: Record<Lead['status'], string> = {
  new: CONSOLE_BADGE_INFO,
  contacted: CONSOLE_BADGE_WARN,
  qualified: CONSOLE_BADGE_LIVE,
  converted: CONSOLE_BADGE_LIVE,
  lost: CONSOLE_BADGE_MUTED,
};

function SourceIcon({ source }: { source: string }) {
  if (source === 'whatsapp') return <MessageCircle className="w-3.5 h-3.5 text-action-hover" />;
  if (source === 'instagram') return <Instagram className="w-3.5 h-3.5 text-amber-300" />;
  if (source === 'sms') return <Phone className="w-3.5 h-3.5 text-ink-secondary" />;
  if (source === 'outbound_finder') return <Sparkles className="w-3.5 h-3.5 text-action-hover" />;
  return <Globe className="w-3.5 h-3.5 text-ink-muted" />;
}

const CRM_TABS: Array<{ id: CrmWorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'pipeline', label: 'Pipeline', icon: Kanban },
  { id: 'directory', label: 'Directory', icon: Users },
  { id: 'finder', label: 'Lead Finder', icon: Search },
  { id: 'sequences', label: 'Sequences', icon: Workflow },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
];

export function CrmSection() {
  const {
    leads,
    deals,
    pipelines,
    teamMembers,
    analytics,
    selectedPipelineId,
    activeTab,
    loading,
    error,
    searchQuery,
    statusFilter,
    sourceFilter,
    ownerFilter,
    selectedLeadId,
    workspace,
    workspaceLoading,
    finderResults,
    finderLoading,
    finderLocationLabel,
    finderProvider,
    finderError,
    sequences,
    enrollments,
    sequencesLoading,
    setActiveTab,
    setSearchQuery,
    setStatusFilter,
    setSourceFilter,
    setOwnerFilter,
    fetchLeads,
    createLead,
    updateLead,
    deleteLead,
    importLeads,
    createDeal,
    moveDealStage,
    moveLeadStage,
    openLeadDrawer,
    closeLeadDrawer,
    runLeadAction,
    searchProspects,
    importFinderCandidates,
    fetchSequences,
    createSequence,
    updateSequence,
    toggleSequenceActive,
    updateEnrollmentStatus,
    deleteSequence,
    enrollLeadsInSequence,
  } = useCrmStore();

  const user = useAuthStore((s) => s.user);
  const wsCtx = useOptionalWorkspaceContext();
  const currencyCode = wsCtx?.locale.currency || 'USD';
  const fmtMoney = (n: number) =>
    wsCtx ? wsCtx.formatWorkspaceCurrency(Math.round(n)) : `$${Math.round(n).toLocaleString()}`;
  const isAdmin = useAdminStore((s) => s.isAdmin);
  const [finderScope, setFinderScope] = useState<{ userId: string; workspaceId: string } | null>(null);
  const finderUserId = user?.id;
  useEffect(() => {
    if (activeTab !== 'finder' || !finderUserId) return;
    let active = true;
    void resolveClientOrganizationId(finderUserId).then((workspaceId) => {
      if (active) setFinderScope(workspaceId ? { userId: finderUserId, workspaceId } : null);
    }).catch(() => { if (active) setFinderScope(null); });
    return () => { active = false; };
  }, [activeTab, finderUserId]);
  const finderWorkspaceId = finderScope?.userId === finderUserId ? finderScope?.workspaceId ?? null : null;
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Add Customer Modal State (preserves Cancel & Klaus Schneider placeholder behavior)
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCustomer, setNewCustomer] = useState({
    name: '',
    companyName: '',
    phone: '',
    email: '',
    website: '',
    city: '',
    industry: '',
    dealValue: '',
    stageId: '',
    notes: '',
  });
  const [submittingCustomer, setSubmittingCustomer] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [segmentFilter, setSegmentFilter] = useState<'all' | 'high_fit' | 'contactable' | 'active_pipeline' | 'opted_in'>('all');
  const [industryCategoryFilter, setIndustryCategoryFilter] = useState<string>('all');
  const [staleModeFilter, setStaleModeFilter] = useState<'all' | 'stale' | 'overdue' | 'active' | 'snoozed' | 'opted_in_only' | 'opted_out'>('all');
  const [segmentSeqId, setSegmentSeqId] = useState<string>('');
  const [segmentNotice, setSegmentNotice] = useState<string | null>(null);
  const [enrollingSegment, setEnrollingSegment] = useState(false);

  // Saved Filters + Workspace Duplicate Scan State (Upgrades 11 & 14)
  const [savedFilters, setSavedFilters] = useState<SavedFilterView[]>([]);
  const [saveFilterOpen, setSaveFilterOpen] = useState(false);
  const [newFilterName, setNewFilterName] = useState('');
  const [newFilterScope, setNewFilterScope] = useState<'personal' | 'shared'>('personal');
  const [duplicateClusters, setDuplicateClusters] = useState<WorkspaceDuplicateCluster[]>([]);
  const [dupScannerOpen, setDupScannerOpen] = useState(false);
  const [dupBusy, setDupBusy] = useState(false);

  // New Deal Modal State
  const [showDealModal, setShowDealModal] = useState(false);
  const [dealForm, setDealForm] = useState({
    leadId: '',
    title: '',
    value: '1200',
    stageId: '',
  });

  useEffect(() => {
    const loadCrm = () => {
      if (user?.id || isAdmin) {
        void fetchLeads();
        void fetchSequences();
        crmFetch<{ success: boolean; filters?: SavedFilterView[] }>('/api/crm/filters', { cache: 'no-store' })
          .then((res) => {
            if (res.ok && Array.isArray(res.data?.filters)) {
              setSavedFilters(res.data.filters);
            }
          })
          .catch(() => {});
      }
    };
    loadCrm();
    const onWorkspaceChanged = () => {
      setSavedFilters([]);
      setDuplicateClusters([]);
      loadCrm();
    };
    window.addEventListener('starx:workspace-changed', onWorkspaceChanged);
    return () => window.removeEventListener('starx:workspace-changed', onWorkspaceChanged);
  }, [user?.id, isAdmin, fetchLeads, fetchSequences]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncLeadParam = () => {
      const targetLeadId = new URLSearchParams(window.location.search).get('leadId');
      if (targetLeadId && /^[0-9a-f-]{36}$/i.test(targetLeadId)) {
        void openLeadDrawer(targetLeadId);
      }
    };
    syncLeadParam();
    window.addEventListener('popstate', syncLeadParam);
    return () => window.removeEventListener('popstate', syncLeadParam);
  }, [openLeadDrawer]);

  const activePipeline = useMemo(
    () => pipelines.find((p) => p.id === selectedPipelineId) || pipelines.find((p) => p.is_default) || pipelines[0],
    [pipelines, selectedPipelineId]
  );

  const stages = useMemo(
    () => [...(activePipeline?.stages || [])].sort((a, b) => a.position - b.position),
    [activePipeline]
  );

  const staleMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeStaleLeadStatus>>();
    for (const lead of leads) {
      map.set(lead.id, computeStaleLeadStatus(lead));
    }
    return map;
  }, [leads]);

  const staleSummaryCount = useMemo(
    () => Array.from(staleMap.values()).filter((s) => s.isStale).length,
    [staleMap]
  );

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      const matchesSearch =
        !q ||
        lead.name.toLowerCase().includes(q) ||
        (lead.company_name || '').toLowerCase().includes(q) ||
        (lead.email || '').toLowerCase().includes(q) ||
        (lead.phone || '').toLowerCase().includes(q) ||
        (lead.city || '').toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' || lead.status === statusFilter;
      const matchesSource = sourceFilter === 'all' || lead.source === sourceFilter;
      const matchesOwner = ownerFilter === 'all' || lead.owner_id === ownerFilter;
      const isHighFit = Number(lead.score || 0) >= 70;
      const isContactable = Boolean(lead.email || lead.phone);
      const isActivePipe = lead.status === 'new' || lead.status === 'contacted' || lead.status === 'qualified';
      const isOptedIn =
        !lead.outreach_opt_out &&
        ((lead as any).enrichment_data?.marketingOptIn === true ||
          (lead.source !== 'outbound_finder' && (lead as any).enrichment_data?.consentStatus !== 'not_opted_in'));
      const matchesSegment =
        segmentFilter === 'all' ||
        (segmentFilter === 'high_fit' && isHighFit) ||
        (segmentFilter === 'contactable' && isContactable) ||
        (segmentFilter === 'active_pipeline' && isActivePipe) ||
        (segmentFilter === 'opted_in' && isOptedIn);
      const matchedIndustry = lead.industry ? resolveCanonicalIndustry(lead.industry) : null;
      const matchesIndustryCat =
        industryCategoryFilter === 'all' ||
        (matchedIndustry ? matchedIndustry.categoryId === industryCategoryFilter : industryCategoryFilter === 'other');

      const staleEval = staleMap.get(lead.id);
      const matchesStale =
        staleModeFilter === 'all' ||
        (staleModeFilter === 'stale' && Boolean(staleEval?.isStale)) ||
        (staleModeFilter === 'overdue' && Boolean(staleEval?.isOverdueFollowUp)) ||
        (staleModeFilter === 'active' && staleEval?.status === 'active') ||
        (staleModeFilter === 'snoozed' && staleEval?.status === 'snoozed') ||
        (staleModeFilter === 'opted_out' && staleEval?.status === 'opted_out');

      return matchesSearch && matchesStatus && matchesSource && matchesOwner && matchesSegment && matchesIndustryCat && matchesStale;
    });
  }, [leads, searchQuery, statusFilter, sourceFilter, ownerFilter, segmentFilter, industryCategoryFilter, staleModeFilter, staleMap]);

  const allowedBoardLeadIds = useMemo(
    () => new Set(filteredLeads.map((l) => l.id)),
    [filteredLeads]
  );

  const handleSaveCurrentFilter = async () => {
    if (!newFilterName.trim()) return;
    const res = await crmFetch<{ success: boolean; filter?: SavedFilterView }>('/api/crm/filters', {
      method: 'POST',
      body: JSON.stringify({
        name: newFilterName.trim(),
        scope: newFilterScope,
        filterConfig: {
          search: searchQuery,
          status: statusFilter,
          source: sourceFilter,
          ownerId: ownerFilter,
          segment: segmentFilter,
          industryCategory: industryCategoryFilter,
          staleMode: staleModeFilter === 'opted_in_only' ? 'all' : staleModeFilter,
        },
      }),
    });
    if (res.ok && res.data?.filter) {
      setSavedFilters((prev) => [res.data!.filter!, ...prev]);
      setNewFilterName('');
      setSaveFilterOpen(false);
    }
  };

  const applySavedFilter = (cfg: SavedFilterView['filterConfig']) => {
    setSearchQuery(cfg.search || '');
    setStatusFilter(cfg.status || 'all');
    setSourceFilter(cfg.source || 'all');
    setOwnerFilter(cfg.ownerId || 'all');
    setSegmentFilter((cfg.segment as any) || 'all');
    setIndustryCategoryFilter(cfg.industryCategory || 'all');
    setStaleModeFilter((cfg.staleMode as any) || 'all');
  };

  const handleDeleteSavedFilter = async (id: string) => {
    const res = await crmFetch<{ success: boolean }>(`/api/crm/filters?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setSavedFilters((prev) => prev.filter((f) => f.id !== id));
    }
  };

  const handleScanDuplicates = async () => {
    setDupScannerOpen(true);
    setDupBusy(true);
    const res = await crmFetch<{ success: boolean; clusters?: WorkspaceDuplicateCluster[] }>(
      '/api/crm/duplicates',
      { cache: 'no-store' }
    );
    if (res.ok && Array.isArray(res.data?.clusters)) {
      setDuplicateClusters(res.data.clusters);
    }
    setDupBusy(false);
  };

  const handleMergeClusterPair = async (targetLeadId: string, sourceLeadId: string) => {
    if (!user?.id || dupBusy) return;
    setDupBusy(true);
    const res = await crmFetch('/api/crm/customers/merge', {
      method: 'POST',
      body: JSON.stringify({
        userId: user.id,
        targetLeadId,
        sourceLeadId,
        actorId: user.id,
      }),
    });
    if (res.ok) {
      setSegmentNotice('Merged duplicate contact safely. Related deals, chats, and timeline preserved.');
      await fetchLeads();
      await handleScanDuplicates();
    } else {
      setSegmentNotice(res.error || 'Could not merge duplicate contact.');
    }
    setDupBusy(false);
  };

  const resetCustomerModal = () => {
    setShowAddModal(false);
    setModalError(null);
    setNewCustomer({
      name: '',
      companyName: '',
      phone: '',
      email: '',
      website: '',
      city: '',
      industry: '',
      dealValue: '',
      stageId: '',
      notes: '',
    });
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomer.name.trim()) return;
    setSubmittingCustomer(true);
    setModalError(null);
    try {
      const res = await createLead({
        name: newCustomer.name.trim(),
        companyName: newCustomer.companyName.trim() || null,
        phone: newCustomer.phone.trim() || null,
        email: newCustomer.email.trim() || null,
        website: newCustomer.website.trim() || null,
        city: newCustomer.city.trim() || null,
        industry: newCustomer.industry.trim() || null,
        dealValue: Number(newCustomer.dealValue) || 0,
        pipelineId: activePipeline?.id,
        stageId: newCustomer.stageId || stages[0]?.id,
        notes: newCustomer.notes.trim() || null,
        createDeal: Boolean(newCustomer.dealValue && Number(newCustomer.dealValue) > 0),
      });
      if (res.error) {
        setModalError(res.error);
        return;
      }
      if (res.duplicateWarnings && res.duplicateWarnings.length > 0) {
        setSegmentNotice(
          `Saved "${newCustomer.name.trim()}", and flagged ${res.duplicateWarnings.length} potential duplicate contact(s) (${res.duplicateWarnings[0].name}). Click "Scan Duplicates" to review.`
        );
      }
      resetCustomerModal();
    } finally {
      setSubmittingCustomer(false);
    }
  };

  const handleOpenNewDeal = (stageId?: string) => {
    setDealForm({
      leadId: leads[0]?.id || '',
      title: leads[0] ? `${leads[0].company_name || leads[0].name} — Retainer` : '',
      value: '1500',
      stageId: stageId || stages[0]?.id || '',
    });
    setShowDealModal(true);
  };

  const handleSaveDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dealForm.leadId || !dealForm.title.trim()) return;
    await createDeal({
      leadId: dealForm.leadId,
      title: dealForm.title.trim(),
      value: Number(dealForm.value) || 0,
      pipelineId: activePipeline?.id,
      stageId: dealForm.stageId || stages[0]?.id,
    });
    setShowDealModal(false);
  };

  const handleExportCSV = () => {
    const headers = ['Name', 'Company', 'Phone', 'Email', 'City', 'Industry', 'Deal Value', 'Status', 'Source', 'Score'];
    const rows = filteredLeads.map((l) => [
      `"${(l.name || '').replace(/"/g, '""')}"`,
      `"${(l.company_name || '').replace(/"/g, '""')}"`,
      `"${l.phone || ''}"`,
      `"${l.email || ''}"`,
      `"${(l.city || '').replace(/"/g, '""')}"`,
      `"${(l.industry || '').replace(/"/g, '""')}"`,
      Number(l.deal_value || 0),
      l.status,
      l.source,
      l.score,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `starx-crm-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target?.result as string;
      const lines = text.split('\n').filter((l) => l.trim().length > 0);
      if (lines.length < 2) return;
      const items = lines
        .slice(1)
        .map((line) => {
          const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
          return {
            name: cols[0] || 'Imported Contact',
            phone: cols[1] || undefined,
            email: cols[2] || undefined,
            status: 'new' as const,
            notes: cols[3] || undefined,
          };
        })
        .filter((item) => item.name);
      if (items.length > 0) {
        await importLeads(items);
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-5 tabular-nums">
      <ContextualQuotaBanner resource="crm_contacts" label="CRM Contacts" />
      {/* Top CRM Header & Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div>
          <h1 className={CONSOLE_HEADING}>Revenue CRM & Customer Hub</h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Pipeline forecast, 360° customer intelligence, OpenStreetMap prospecting, and automated outreach sequences.
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 sm:pb-0 sm:flex-wrap">
          <button
            type="button"
            onClick={() => void fetchLeads()}
            className={cn(CONSOLE_BTN_SECONDARY, "whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0")}
            title="Refresh CRM data"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
            <span>Sync</span>
          </button>

          <input type="file" ref={fileInputRef} accept=".csv" onChange={handleCsvUpload} className="hidden" />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={cn(CONSOLE_BTN_SECONDARY, "whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0")}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import CSV</span>
          </button>

          <button type="button" onClick={handleExportCSV} className={cn(CONSOLE_BTN_SECONDARY, "whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0")}>
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>

          <button type="button" onClick={() => void handleScanDuplicates()} className={cn(CONSOLE_BTN_SECONDARY, "whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0")}>
            <GitMerge className="w-3.5 h-3.5" />
            <span>Duplicates</span>
          </button>

          <button type="button" onClick={() => handleOpenNewDeal()} className={cn(CONSOLE_BTN_SECONDARY, "whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0")}>
            <Briefcase className="w-3.5 h-3.5" />
            <span>New Deal</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setShowAddModal(true);
            }}
            className={cn(CONSOLE_BTN_PRIMARY, "whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0")}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Customer</span>
          </button>
        </div>
      </div>

      {/* View Switcher + Filter Bar */}
      <div className={cn(CONSOLE_PANEL, 'p-2.5 sm:p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3')}>
        <div className="flex flex-nowrap sm:flex-wrap items-center gap-1 bg-surface p-1 rounded-xl border border-divider overflow-x-auto scrollbar-none">
          {CRM_TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 sm:py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer',
                activeTab === id
                  ? 'bg-raised text-action-hover border border-divider'
                  : 'text-ink-secondary hover:text-ink'
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {(activeTab === 'pipeline' || activeTab === 'directory') && (
          <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
            <div className="relative min-w-[200px] flex-1 max-w-xs">
              <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search contacts, companies, emails..."
                className={cn(CONSOLE_INPUT, 'w-full pl-8 pr-3 py-2 sm:py-1.5 text-base md:text-xs')}
              />
            </div>

            {activeTab === 'directory' && (
              <>
                <select
                  aria-label="Filter by segment"
                  value={segmentFilter}
                  onChange={(e) => setSegmentFilter(e.target.value as any)}
                  className={cn(CONSOLE_INPUT, 'px-2.5 py-1.5 text-xs cursor-pointer')}
                >
                  <option value="all">All segments</option>
                  <option value="high_fit">High fit (70+)</option>
                  <option value="contactable">Contactable</option>
                  <option value="active_pipeline">Active pipeline</option>
                  <option value="opted_in">Opt-in eligible</option>
                </select>
                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className={cn(CONSOLE_INPUT, 'px-2.5 py-1.5 text-xs cursor-pointer')}
                >
                  <option value="all">All statuses</option>
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="qualified">Qualified</option>
                  <option value="converted">Converted</option>
                  <option value="lost">Lost</option>
                </select>
                <select
                  aria-label="Filter by source"
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value)}
                  className={cn(CONSOLE_INPUT, 'px-2.5 py-1.5 text-xs cursor-pointer')}
                >
                  <option value="all">All sources</option>
                  <option value="outbound_finder">Lead Finder</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="instagram">Instagram</option>
                  <option value="email">Email</option>
                  <option value="demo_request">Demo Request</option>
                  <option value="web_chat">Web Chat</option>
                  <option value="manual">Manual</option>
                  <option value="csv_import">CSV Import</option>
                </select>
                <select
                  aria-label="Filter by stale status"
                  value={staleModeFilter}
                  onChange={(e) => setStaleModeFilter(e.target.value as any)}
                  className={cn(CONSOLE_INPUT, 'px-2.5 py-1.5 text-xs cursor-pointer')}
                >
                  <option value="all">All activity ({leads.length})</option>
                  <option value="stale">Stale / needs follow-up ({staleSummaryCount})</option>
                  <option value="overdue">Overdue follow-ups</option>
                  <option value="active">Recently active</option>
                  <option value="snoozed">Snoozed</option>
                  <option value="opted_out">Opted out</option>
                </select>
                <select
                  aria-label="Filter by industry category"
                  value={industryCategoryFilter}
                  onChange={(e) => setIndustryCategoryFilter(e.target.value)}
                  className={cn(CONSOLE_INPUT, 'px-2.5 py-1.5 text-xs cursor-pointer')}
                >
                  <option value="all">All industries</option>
                  {INDUSTRY_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </>
            )}

            {activeTab === 'pipeline' && (
              <select
                aria-label="Filter pipeline by stale status"
                value={staleModeFilter}
                onChange={(e) => setStaleModeFilter(e.target.value as any)}
                className={cn(CONSOLE_INPUT, 'px-2.5 py-2 sm:py-1.5 text-base md:text-xs cursor-pointer')}
              >
                <option value="all">All activity</option>
                <option value="stale">Needs follow-up ({staleSummaryCount})</option>
                <option value="overdue">Overdue follow-ups</option>
              </select>
            )}

            <button
              type="button"
              onClick={() => setSaveFilterOpen((v) => !v)}
              className={cn(CONSOLE_BTN_SECONDARY, 'px-2.5 py-1.5 text-xs')}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>Save view</span>
            </button>

            {teamMembers.length > 0 && (
              <select
                aria-label="Filter by deal owner"
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
                className={cn(CONSOLE_INPUT, 'px-2.5 py-1.5 text-xs cursor-pointer')}
              >
                <option value="all">All owners</option>
                {teamMembers.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {/* Saved Filter Views & Built-in Quick Lenses */}
      {(activeTab === 'pipeline' || activeTab === 'directory') && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => applySavedFilter({})}
            className={cn(
              'px-2.5 py-1 rounded-full border cursor-pointer transition-colors',
              staleModeFilter === 'all' && segmentFilter === 'all' && statusFilter === 'all'
                ? 'bg-selected/15 border-selected/35 text-ink font-medium'
                : 'bg-surface border-divider text-ink-muted hover:text-ink'
            )}
          >
            All leads
          </button>
          <button
            type="button"
            onClick={() => applySavedFilter({ staleMode: 'stale' })}
            className={cn(
              'inline-flex items-center gap-1 px-2.5 py-1 rounded-full border cursor-pointer transition-colors',
              staleModeFilter === 'stale'
                ? 'bg-amber-400/15 border-amber-400/35 text-amber-200 font-medium'
                : 'bg-surface border-divider text-ink-muted hover:text-ink'
            )}
          >
            <Clock className="w-3 h-3" />
            <span>Stale follow-ups ({staleSummaryCount})</span>
          </button>
          {savedFilters.map((f) => (
            <div key={f.id} className="inline-flex items-center gap-1 rounded-full border border-divider bg-surface px-2.5 py-1">
              <button
                type="button"
                onClick={() => applySavedFilter(f.filterConfig)}
                className="text-ink-secondary hover:text-ink cursor-pointer"
              >
                {f.name}
                {f.scope === 'shared' ? ' (Team)' : ''}
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteSavedFilter(f.id)}
                aria-label={`Delete saved view ${f.name}`}
                className="text-ink-muted hover:text-state-error-ink cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {saveFilterOpen && (
        <div className={cn(CONSOLE_SUBCARD, 'p-3 flex flex-wrap items-center gap-2 text-xs')}>
          <input
            type="text"
            value={newFilterName}
            onChange={(e) => setNewFilterName(e.target.value)}
            placeholder="Saved view name (e.g. High-fit Stale Dental Leads)"
            className={cn(CONSOLE_INPUT, 'flex-1 min-w-[200px] px-3 py-1.5 text-xs')}
          />
          <select
            value={newFilterScope}
            onChange={(e) => setNewFilterScope(e.target.value as 'personal' | 'shared')}
            className={cn(CONSOLE_INPUT, 'px-2.5 py-1.5 text-xs')}
          >
            <option value="personal">Personal view</option>
            <option value="shared">Shared workspace view</option>
          </select>
          <button
            type="button"
            disabled={!newFilterName.trim()}
            onClick={() => void handleSaveCurrentFilter()}
            className={CONSOLE_BTN_PRIMARY}
          >
            Save filter view
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl bg-state-error/10 border border-state-error/25 px-4 py-3 text-xs text-state-error-ink">
          {error}
        </div>
      )}

      {/* Active Workspace Tab */}
      {activeTab === 'pipeline' && (
        <CrmPipelineBoard
          pipeline={activePipeline}
          deals={deals}
          leads={leads}
          teamMembers={teamMembers}
          analytics={analytics}
          searchQuery={searchQuery}
          ownerFilter={ownerFilter}
          allowedLeadIds={allowedBoardLeadIds}
          onMoveDealStage={moveDealStage}
          onMoveLeadStage={moveLeadStage}
          onOpenLead={(id) => void openLeadDrawer(id)}
          onOpenNewDealModal={handleOpenNewDeal}
        />
      )}

      {activeTab === 'directory' && (
        <div className={CONSOLE_PANEL_FLUSH}>
          <div className="px-4 py-3 border-b border-divider flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-ink">Customer directory & segmentation</h2>
              <span className="text-xs text-ink-muted">{filteredLeads.length} records in segment</span>
            </div>
            {sequences.length > 0 && filteredLeads.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Sequence for segment enrollment"
                  value={segmentSeqId}
                  onChange={(e) => setSegmentSeqId(e.target.value)}
                  className={cn(CONSOLE_INPUT, 'px-2.5 py-1.5 text-xs cursor-pointer')}
                >
                  <option value="">Enroll segment in sequence...</option>
                  {sequences.map((seq) => (
                    <option key={seq.id} value={seq.id}>
                      {seq.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!segmentSeqId || enrollingSegment}
                  onClick={async () => {
                    if (!segmentSeqId) return;
                    setEnrollingSegment(true);
                    setSegmentNotice(null);
                    const res = await enrollLeadsInSequence(
                      segmentSeqId,
                      filteredLeads.slice(0, 100).map((l) => l.id)
                    );
                    setEnrollingSegment(false);
                    if (!res.error) {
                      setSegmentNotice(
                        `Enrolled ${res.enrolled} lead(s); skipped ${res.skipped} (duplicates or unconsented directory contacts).`
                      );
                    } else {
                      setSegmentNotice(res.error || 'Segment enrollment failed.');
                    }
                  }}
                  className={CONSOLE_BTN_SECONDARY}
                >
                  {enrollingSegment ? 'Enrolling...' : 'Enroll segment'}
                </button>
              </div>
            )}
          </div>
          {segmentNotice && (
            <div className="px-4 py-2 text-xs text-selected border-b border-divider bg-selected/5">
              {segmentNotice}
            </div>
          )}

          <div className="md:hidden divide-y divide-divider">
            {filteredLeads.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-ink-muted">
                {loading
                  ? 'Loading customers...'
                  : 'No customers match the current filter. Try Open Lead Finder or Add Customer.'}
              </div>
            ) : (
              filteredLeads.map((lead) => (
                <button
                  key={lead.id}
                  type="button"
                  onClick={() => void openLeadDrawer(lead.id)}
                  className="w-full text-left p-4 space-y-2 hover:bg-raised/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink truncate">{lead.name}</p>
                      {(lead.company_name || lead.city) && (
                        <p className="text-[11px] text-ink-muted truncate mt-0.5">
                          {[lead.company_name, lead.city].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                    <span className={cn(CONSOLE_BADGE_LIVE, 'shrink-0')}>
                      Fit {lead.score ?? 0}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-secondary">
                    <span className="truncate">{lead.phone || lead.email || lead.source || 'Direct'}</span>
                    <span className="font-mono text-ink">
                      {fmtMoney(Number(lead.deal_value || 0))}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-divider text-[11px] font-medium text-ink-muted">
                  <th className="py-3 px-4">Customer & Company</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4">Deal Value</th>
                  <th className="py-3 px-4">Fit Score</th>
                  <th className="py-3 px-4">Stage / Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider text-xs">
                {filteredLeads.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 px-4 text-center text-ink-muted">
                      {loading
                        ? 'Loading customers...'
                        : 'No customers match the current filter. Try Open Lead Finder or Add Customer.'}
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map((lead) => (
                    <tr key={lead.id} className={CONSOLE_ROW}>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => void openLeadDrawer(lead.id)}
                          className="text-left group cursor-pointer"
                        >
                          <p className="font-medium text-ink group-hover:text-action-hover transition-colors flex items-center gap-1.5">
                            <span>{lead.name}</span>
                            <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                          </p>
                          {(lead.company_name || lead.city) && (
                            <p className="text-[11px] text-ink-muted flex items-center gap-1 mt-0.5">
                              <Building2 className="w-3 h-3" />
                              {[lead.company_name, lead.city].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-ink-secondary space-y-0.5">
                        {lead.email && (
                          <div className="flex items-center gap-1.5">
                            <Mail className="w-3 h-3 text-ink-muted" />
                            <span className="truncate max-w-[190px]">{lead.email}</span>
                          </div>
                        )}
                        {lead.phone && (
                          <div className="flex items-center gap-1.5">
                            <Phone className="w-3 h-3 text-ink-muted" />
                            <span>{lead.phone}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1.5 text-ink-secondary capitalize">
                          <SourceIcon source={lead.source} />
                          <span>{lead.source.replace('_', ' ')}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 font-medium text-ink">
                        {fmtMoney(Number(lead.deal_value || 0))}
                      </td>
                      <td className="py-3 px-4">
                        <span className={lead.score >= 70 ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>
                          {lead.score}/100
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          aria-label={`Status for ${lead.name}`}
                          value={lead.status}
                          onChange={(e) => void updateLead(lead.id, { status: e.target.value as Lead['status'] })}
                          className={cn(
                            STATUS_BADGE[lead.status] || CONSOLE_BADGE_MUTED,
                            'cursor-pointer outline-none bg-surface'
                          )}
                        >
                          <option value="new">New</option>
                          <option value="contacted">Contacted</option>
                          <option value="qualified">Qualified</option>
                          <option value="converted">Converted</option>
                          <option value="lost">Lost</option>
                        </select>
                        {staleMap.get(lead.id)?.isStale && (
                          <span className={cn(CONSOLE_BADGE_WARN, 'ml-1.5')}>
                            {staleMap.get(lead.id)?.label}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openLeadDrawer(lead.id)}
                            className={CONSOLE_BTN_SECONDARY}
                          >
                            360° View
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteLead(lead.id)}
                            aria-label={`Delete ${lead.name}`}
                            className="p-1.5 rounded-lg text-ink-muted hover:text-state-error-ink hover:bg-raised cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'finder' && (
        <CrmLeadFinderView
          key={finderWorkspaceId || 'finder-loading'}
          workspaceId={finderWorkspaceId}
          results={finderWorkspaceId ? finderResults : []}
          loading={finderLoading}
          locationLabel={finderLocationLabel}
          provider={finderProvider}
          error={finderError}
          pipelines={pipelines}
          sequences={sequences}
          onSearch={searchProspects}
          onImport={importFinderCandidates}
        />
      )}

      {activeTab === 'sequences' && (
        <CrmSequencesView
          sequences={sequences}
          enrollments={enrollments}
          leads={leads}
          loading={sequencesLoading}
          onCreateSequence={createSequence}
          onUpdateSequence={updateSequence}
          onToggleSequence={toggleSequenceActive}
          onUpdateEnrollmentStatus={updateEnrollmentStatus}
          onDeleteSequence={deleteSequence}
          onEnrollLeads={enrollLeadsInSequence}
        />
      )}

      {activeTab === 'analytics' && <CrmAnalyticsView analytics={analytics} />}

      {/* Add Customer & Optional Deal Modal */}
      <GlassModal
        open={showAddModal}
        onClose={resetCustomerModal}
        title="Add Customer to CRM"
        subtitle="Create a contact record and optionally attach a pipeline deal."
        maxWidth="lg"
      >
        <form onSubmit={handleAddCustomer} className="space-y-4">
          {modalError && (
            <div role="alert" className="rounded-lg bg-state-error/10 border border-state-error/25 px-3 py-2 text-xs text-state-error-ink">
              {modalError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-ink-secondary mb-1">Full name *</label>
              <input
                type="text"
                required
                value={newCustomer.name}
                onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                placeholder="e.g. Klaus Schneider"
                className={cn(CONSOLE_INPUT, 'w-full px-3 py-2 text-xs')}
              />
            </div>
            <div>
              <label className="block text-xs text-ink-secondary mb-1">Company / business</label>
              <input
                type="text"
                value={newCustomer.companyName}
                onChange={(e) => setNewCustomer({ ...newCustomer, companyName: e.target.value })}
                placeholder="e.g. Schneider Aesthetics GmbH"
                className={cn(CONSOLE_INPUT, 'w-full px-3 py-2 text-xs')}
              />
            </div>
            <div>
              <label className="block text-xs text-ink-secondary mb-1">Email address</label>
              <input
                type="email"
                value={newCustomer.email}
                onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })}
                placeholder="klaus@company.de"
                className={cn(CONSOLE_INPUT, 'w-full px-3 py-2 text-xs')}
              />
            </div>
            <div>
              <label className="block text-xs text-ink-secondary mb-1">Phone / WhatsApp</label>
              <input
                type="text"
                value={newCustomer.phone}
                onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
                placeholder="+49 170 0000000"
                className={cn(CONSOLE_INPUT, 'w-full px-3 py-2 text-xs')}
              />
            </div>
            <div>
              <label className="block text-xs text-ink-secondary mb-1">City</label>
              <input
                type="text"
                value={newCustomer.city}
                onChange={(e) => setNewCustomer({ ...newCustomer, city: e.target.value })}
                placeholder="Berlin"
                className={cn(CONSOLE_INPUT, 'w-full px-3 py-2 text-xs')}
              />
            </div>
            <div>
              <IndustrySelector
                label="Industry"
                value={newCustomer.industry}
                mode="workspace"
                variant="console"
                compact
                placeholder="Select industry or business type..."
                onChange={(sel) => setNewCustomer({ ...newCustomer, industry: sel.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-ink-secondary mb-1">Expected deal value ({currencyCode})</label>
              <input
                type="number"
                min={0}
                value={newCustomer.dealValue}
                onChange={(e) => setNewCustomer({ ...newCustomer, dealValue: e.target.value })}
                placeholder="1500"
                className={cn(CONSOLE_INPUT, 'w-full px-3 py-2 text-xs')}
              />
            </div>
            <div>
              <label className="block text-xs text-ink-secondary mb-1">Initial stage</label>
              <select
                value={newCustomer.stageId || stages[0]?.id || ''}
                onChange={(e) => setNewCustomer({ ...newCustomer, stageId: e.target.value })}
                className={cn(CONSOLE_INPUT, 'w-full px-3 py-2 text-xs cursor-pointer')}
              >
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-ink-secondary mb-1">Website</label>
            <input
              type="text"
              value={newCustomer.website}
              onChange={(e) => setNewCustomer({ ...newCustomer, website: e.target.value })}
              placeholder="https://example.de"
              className={cn(CONSOLE_INPUT, 'w-full px-3 py-2 text-xs')}
            />
          </div>

          <div>
            <label className="block text-xs text-ink-secondary mb-1">Context / notes</label>
            <textarea
              rows={2}
              value={newCustomer.notes}
              onChange={(e) => setNewCustomer({ ...newCustomer, notes: e.target.value })}
              placeholder="Any discovery context or requested services..."
              className={cn(CONSOLE_INPUT, 'w-full px-3 py-2 text-xs resize-none')}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={resetCustomerModal} className={CONSOLE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" disabled={submittingCustomer} className={CONSOLE_BTN_PRIMARY}>
              {submittingCustomer ? 'Saving...' : 'Save Customer'}
            </button>
          </div>
        </form>
      </GlassModal>

      {/* New Deal Modal */}
      <GlassModal
        open={showDealModal}
        onClose={() => setShowDealModal(false)}
        title="Create Pipeline Deal"
        subtitle="Attach a tracked revenue opportunity to any CRM contact."
        maxWidth="md"
      >
        <form onSubmit={handleSaveDeal} className="space-y-4">
          <div>
            <label className="block text-xs text-ink-secondary mb-1">Customer *</label>
            <select
              required
              value={dealForm.leadId}
              onChange={(e) => {
                const chosen = leads.find((l) => l.id === e.target.value);
                setDealForm({
                  ...dealForm,
                  leadId: e.target.value,
                  title: chosen ? `${chosen.company_name || chosen.name} — Deal` : dealForm.title,
                });
              }}
              className={cn(CONSOLE_INPUT, 'w-full px-3 py-2 text-xs cursor-pointer')}
            >
              <option value="">Select customer...</option>
              {leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} {l.company_name ? `(${l.company_name})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-ink-secondary mb-1">Deal title *</label>
            <input
              type="text"
              required
              value={dealForm.title}
              onChange={(e) => setDealForm({ ...dealForm, title: e.target.value })}
              placeholder="e.g. Annual Receptionist Retainer"
              className={cn(CONSOLE_INPUT, 'w-full px-3 py-2 text-xs')}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-ink-secondary mb-1">Deal value ({currencyCode})</label>
              <input
                type="number"
                min={0}
                value={dealForm.value}
                onChange={(e) => setDealForm({ ...dealForm, value: e.target.value })}
                className={cn(CONSOLE_INPUT, 'w-full px-3 py-2 text-xs')}
              />
            </div>
            <div>
              <label className="block text-xs text-ink-secondary mb-1">Stage</label>
              <select
                value={dealForm.stageId}
                onChange={(e) => setDealForm({ ...dealForm, stageId: e.target.value })}
                className={cn(CONSOLE_INPUT, 'w-full px-3 py-2 text-xs cursor-pointer')}
              >
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowDealModal(false)} className={CONSOLE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" className={CONSOLE_BTN_PRIMARY}>
              Create Deal
            </button>
          </div>
        </form>
      </GlassModal>

      {/* Workspace Duplicate Contacts Modal */}
      <GlassModal
        open={dupScannerOpen}
        onClose={() => setDupScannerOpen(false)}
        title="Duplicate Contact Review"
        subtitle="Contacts sharing normalized emails, phone numbers, or company identities. Merging never runs automatically."
        maxWidth="lg"
      >
        <div className="space-y-3 text-xs max-h-[60vh] overflow-y-auto console-scroll">
          {dupBusy ? (
            <p className="text-ink-muted py-6 text-center">Scanning workspace contacts for duplicates...</p>
          ) : duplicateClusters.length === 0 ? (
            <p className="text-ink-muted py-6 text-center">No potential duplicate contacts found in this workspace.</p>
          ) : (
            duplicateClusters.map((cluster) => (
              <div key={cluster.primaryLead.id} className={cn(CONSOLE_SUBCARD, 'p-3.5 space-y-2.5')}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-ink">{cluster.primaryLead.name}</span>
                    <span className="text-ink-muted ml-2">
                      {cluster.primaryLead.email || cluster.primaryLead.phone || 'Primary contact'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDupScannerOpen(false);
                      void openLeadDrawer(cluster.primaryLead.id);
                    }}
                    className={CONSOLE_BTN_SECONDARY}
                  >
                    Open 360°
                  </button>
                </div>

                {cluster.duplicates.map((dup) => (
                  <div
                    key={dup.leadId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/25 bg-amber-400/10 p-2.5"
                  >
                    <div>
                      <p className="font-medium text-ink">
                        {dup.name}{' '}
                        <span className="text-[11px] text-amber-200 font-mono">
                          ({dup.matchReason.replace('_', ' ')} · {Math.round(dup.confidence * 100)}%)
                        </span>
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {dup.email || dup.phone || dup.companyName || dup.leadId}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={dupBusy}
                      onClick={() => void handleMergeClusterPair(cluster.primaryLead.id, dup.leadId)}
                      className={CONSOLE_BTN_PRIMARY}
                    >
                      <GitMerge className="w-3.5 h-3.5" />
                      <span>Merge into {cluster.primaryLead.name.split(' ')[0]}</span>
                    </button>
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      </GlassModal>

      {/* Slide-Over 360° Customer Dossier Drawer */}
      <CrmLeadDrawer
        open={Boolean(selectedLeadId)}
        loading={workspaceLoading}
        workspace={workspace}
        sequences={sequences}
        onClose={closeLeadDrawer}
        onRefresh={async () => {
          if (selectedLeadId) await openLeadDrawer(selectedLeadId);
          await fetchLeads();
        }}
        onUpdateLead={updateLead}
        onDeleteLead={deleteLead}
        onRunAction={runLeadAction}
        onEnrollSequence={enrollLeadsInSequence}
        onUpdateEnrollmentStatus={updateEnrollmentStatus}
      />
    </div>
  );
}
