"use client";
import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Layers,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useAuthStore } from "../../store/authStore";
import { useDashboardStore } from "../../store/dashboardStore";
import { useWorkflowStore, type WorkflowTemplateItem } from "../../store/workflowStore";
import { WorkflowCard } from "../../components/dashboard/WorkflowCard";
import { ExecutionConsole } from "../../components/dashboard/ExecutionConsole";
import { CreateWorkflowWizard } from "../../components/dashboard/CreateWorkflowWizard";
import { ContextualQuotaBanner } from "../../components/commercial/ContextualQuotaBanner";
import { useEntitlements } from "../../components/commercial/useEntitlements";
import {
  CONSOLE_BADGE_INFO,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BADGE_WARN,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_INPUT,
  CONSOLE_PANEL,
  CONSOLE_SECTION_TITLE,
  CONSOLE_SUBCARD,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";

export function WorkflowsSection() {
  const logs = useAuthStore((s) => s.logs) || [];
  const clearLogs = useAuthStore((s) => s.clearLogs);
  const setActiveSection = useDashboardStore((s) => s.setActiveSection);

  const {
    workflows: wsWorkflows,
    templates,
    industryLabel,
    categoryLabel,
    loading,
    templatesLoading,
    error,
    fetchWorkflows,
    fetchTemplates,
    updateWorkflow,
    dryRunTemplate,
    installTemplateDraft,
  } = useWorkflowStore();

  useEffect(() => {
    void fetchWorkflows();
    void fetchTemplates();
    const onWorkspaceChanged = () => {
      void fetchWorkflows();
      void fetchTemplates();
    };
    window.addEventListener("starx:workspace-changed", onWorkspaceChanged);
    return () => window.removeEventListener("starx:workspace-changed", onWorkspaceChanged);
  }, [fetchWorkflows, fetchTemplates]);

  const workflows = wsWorkflows;

  const [wizardOpen, setWizardOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [actionBanner, setActionBanner] = useState<{ err: boolean; text: string } | null>(null);

  // Template Preview / Customize / Dry-Run Modal State
  const [previewTpl, setPreviewTpl] = useState<WorkflowTemplateItem | null>(null);
  const [tplVars, setTplVars] = useState<Record<string, string>>({});
  const [tplCustomName, setTplCustomName] = useState("");
  const [tplCustomPrompt, setTplCustomPrompt] = useState("");
  const [sampleMsg, setSampleMsg] = useState("Hi, how much does your service cost and when are you open?");
  const [simOutsideHours, setSimOutsideHours] = useState(false);
  const [dryRunResult, setDryRunResult] = useState<any>(null);
  const [tplBusy, setTplBusy] = useState(false);

  const filteredWorkflows = workflows.filter(
    (w) =>
      w.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      w.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      w.channel.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const liveCount = workflows.filter((w) => w.isActive).length;
  const { snapshot } = useEntitlements();
  const isReadOnly = Boolean(snapshot?.entitlements?.isReadOnly);
  const workflowLimit = snapshot?.entitlements?.limits?.active_workflows ?? Number.MAX_SAFE_INTEGER;
  const activeLimitReached = liveCount >= workflowLimit;

  const handleToggleWorkflow = async (id: string, currentlyActive: boolean, editVersion: number) => {
    setActionBanner(null);
    const res = await updateWorkflow(id, { isActive: !currentlyActive }, editVersion);
    if (!res.ok) {
      setActionBanner({ err: true, text: res.error || "Could not toggle workflow status." });
    }
  };

  const openTemplateModal = (tpl: WorkflowTemplateItem) => {
    setPreviewTpl(tpl);
    const initialVars: Record<string, string> = {};
    for (const v of tpl.variables) {
      initialVars[v.key] = v.defaultValue;
    }
    setTplVars(initialVars);
    setTplCustomName(tpl.name);
    setTplCustomPrompt(tpl.defaultPrompt);
    setDryRunResult(null);
    setActionBanner(null);
  };

  const handleDryRun = async () => {
    if (!previewTpl || tplBusy) return;
    setTplBusy(true);
    const res = await dryRunTemplate({
      templateId: previewTpl.id,
      variables: tplVars,
      customPrompt: tplCustomPrompt,
      sampleMessage: sampleMsg,
      simulateOutsideHours: simOutsideHours,
    });
    setTplBusy(false);
    if (!res.ok) {
      setActionBanner({ err: true, text: res.error || "Dry run failed." });
      return;
    }
    setDryRunResult(res.dryRun);
  };

  const handleInstallInactive = async () => {
    if (!previewTpl || tplBusy) return;
    setTplBusy(true);
    const res = await installTemplateDraft({
      templateId: previewTpl.id,
      variables: tplVars,
      customName: tplCustomName.trim() || previewTpl.name,
      customPrompt: tplCustomPrompt.trim() || undefined,
      channel: previewTpl.channel,
    });
    setTplBusy(false);
    if (!res.ok) {
      setActionBanner({ err: true, text: res.error || "Could not install draft workflow." });
      return;
    }
    setActionBanner({
      err: false,
      text: `Installed "${res.workflow?.name || previewTpl.name}" as an INACTIVE draft. Review or dry-run anytime before turning it live.`,
    });
    setPreviewTpl(null);
  };

  const matchedTemplates = templates.filter((t) => t.isIndustryMatch);
  const generalTemplates = templates.filter((t) => !t.isIndustryMatch);

  return (
    <div className="space-y-6 select-none tabular-nums">
      <ContextualQuotaBanner resource="automation_executions_per_month" label="Automation Runs" />

      {actionBanner && (
        <div
          role="status"
          className={cn(
            "rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3",
            actionBanner.err
              ? "bg-state-error/10 border-state-error/25 text-state-error-ink"
              : "bg-selected/10 border-selected/25 text-selected"
          )}
        >
          <span>{actionBanner.text}</span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="text-current opacity-80 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <h2 className={CONSOLE_SECTION_TITLE}>Workspace workflows</h2>
          <span className={CONSOLE_BADGE_LIVE}>{liveCount} live</span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex items-center w-48 sm:w-56">
            <Search
              className="w-3.5 h-3.5 text-ink-muted absolute left-3 pointer-events-none"
              strokeWidth={1.65}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search workflows"
              className={cn(CONSOLE_INPUT, "w-full h-9 pl-9 pr-3 text-xs")}
            />
          </div>

          <button
            type="button"
            disabled={isReadOnly}
            onClick={() => setWizardOpen(true)}
            className={cn(CONSOLE_BTN_SECONDARY, "h-9 disabled:opacity-50")}
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Quick wizard</span>
          </button>

          <button
            type="button"
            disabled={isReadOnly || activeLimitReached}
            title={isReadOnly ? "Workspace is read-only" : activeLimitReached ? "Active workflow limit reached" : undefined}
            onClick={() => {
              useAuthStore.setState({ selectedWorkflowId: null });
              setActiveSection("workflow_editor");
            }}
            className={cn(CONSOLE_BTN_PRIMARY, "h-9 disabled:opacity-50 disabled:cursor-not-allowed")}
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isReadOnly ? "Read-only" : activeLimitReached ? "Limit reached" : "Custom flow"}</span>
          </button>
        </div>
      </div>

      {/* Industry-Specific Automation Templates (Upgrade 12) */}
      <div className={cn(CONSOLE_PANEL, "space-y-4")}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="w-4 h-4 text-action-hover" />
              <h3 className={CONSOLE_SECTION_TITLE}>
                Industry automation templates
              </h3>
              {industryLabel && <span className={CONSOLE_BADGE_INFO}>{industryLabel}</span>}
              {categoryLabel && <span className={CONSOLE_BADGE_MUTED}>{categoryLabel}</span>}
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              Preview variables, run a non-mutating dry run, and save as an inactive draft until you choose to activate.
            </p>
          </div>
          {templatesLoading && <RefreshCw className="w-3.5 h-3.5 text-ink-muted animate-spin" />}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {[...matchedTemplates, ...generalTemplates].map((tpl) => (
            <div
              key={tpl.id}
              className={cn(
                CONSOLE_SUBCARD,
                "p-3.5 flex flex-col justify-between gap-3",
                tpl.isIndustryMatch && "border-action-hover/30"
              )}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="text-xs font-semibold text-ink">{tpl.name}</span>
                  {tpl.isIndustryMatch && <span className={CONSOLE_BADGE_LIVE}>Recommended</span>}
                </div>
                <p className="text-[11px] text-ink-muted leading-snug">{tpl.description}</p>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className={CONSOLE_BADGE_MUTED}>{tpl.channel}</span>
                  {tpl.requiresConsent && (
                    <span className={CONSOLE_BADGE_WARN}>Opt-in consent gated</span>
                  )}
                </div>
                <p className="text-[10px] text-ink-muted">{tpl.availabilityNote}</p>
              </div>

              <button
                type="button"
                onClick={() => openTemplateModal(tpl)}
                className={cn(CONSOLE_BTN_SECONDARY, "w-full justify-center text-[11px] py-1.5")}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview, customize &amp; dry-run</span>
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Workspace Workflows List */}
      {error && (
        <div role="alert" className="rounded-xl border border-state-error/30 bg-state-error/10 p-3 text-xs text-state-error-ink flex items-center justify-between">
          <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> {error}</span>
          <button type="button" onClick={() => void fetchWorkflows()} className={CONSOLE_BTN_SECONDARY}>Retry</button>
        </div>
      )}

      {loading && filteredWorkflows.length === 0 ? (
        <div className={cn(CONSOLE_PANEL, "p-8 text-center text-xs text-ink-muted")}>
          Loading workspace automations...
        </div>
      ) : filteredWorkflows.length === 0 ? (
        <div className={cn(CONSOLE_PANEL, "p-10 text-center")}>
          <Layers className="w-6 h-6 text-ink-muted mx-auto mb-3" strokeWidth={1.5} />
          <h3 className="text-sm font-medium text-ink">No matching workflows</h3>
          <p className="text-xs text-ink-muted mt-1 max-w-sm mx-auto">
            Install an industry template above or create a custom workflow to automate responses cleanly.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredWorkflows.map((wf) => (
            <WorkflowCard
              key={wf.id}
              workflow={wf}
              onToggle={() => void handleToggleWorkflow(wf.id, wf.isActive, wf.editVersion)}
              onConfigure={() => {
                useAuthStore.setState({ selectedWorkflowId: wf.id });
                setActiveSection("workflow_editor");
              }}
            />
          ))}
        </div>
      )}

      <ExecutionConsole logs={logs} onClear={clearLogs} />

      <AnimatePresence>
        {wizardOpen && (
          <CreateWorkflowWizard open={wizardOpen} onClose={() => setWizardOpen(false)} />
        )}
      </AnimatePresence>

      {/* Template Preview + Dry-Run Modal */}
      {previewTpl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="rounded-2xl bg-canvas-alt border border-divider/12 w-full max-w-2xl p-6 space-y-4 shadow-[0_24px_64px_rgba(0,0,0,0.75)] max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-divider pb-3">
              <div>
                <h3 className="text-sm font-semibold text-ink">{previewTpl.name}</h3>
                <p className="text-[11px] text-ink-muted mt-0.5">{previewTpl.availabilityNote}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTpl(null)}
                aria-label="Close template preview"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto console-scroll space-y-4 pr-1 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-ink-secondary font-medium mb-1">Workflow name</label>
                  <input
                    type="text"
                    value={tplCustomName}
                    onChange={(e) => setTplCustomName(e.target.value)}
                    className={cn(CONSOLE_INPUT, "w-full px-3 py-2 text-xs")}
                  />
                </div>
                {previewTpl.variables.map((v) => (
                  <div key={v.key}>
                    <label className="block text-ink-secondary font-medium mb-1">{v.label}</label>
                    <input
                      type="text"
                      value={tplVars[v.key] ?? ""}
                      onChange={(e) => setTplVars((prev) => ({ ...prev, [v.key]: e.target.value }))}
                      placeholder={v.placeholder}
                      className={cn(CONSOLE_INPUT, "w-full px-3 py-2 text-xs")}
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-ink-secondary font-medium mb-1">AI instruction template</label>
                <textarea
                  rows={3}
                  value={tplCustomPrompt}
                  onChange={(e) => setTplCustomPrompt(e.target.value)}
                  className={cn(CONSOLE_INPUT, "w-full p-2.5 text-xs")}
                />
              </div>

              <div className={cn(CONSOLE_SUBCARD, "p-3.5 space-y-2.5")}>
                <div className="flex items-center justify-between">
                  <span className="font-medium text-ink">Non-mutating Dry-Run Simulator</span>
                  <span className={CONSOLE_BADGE_MUTED}>Simulation Only · Zero writes</span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={sampleMsg}
                    onChange={(e) => setSampleMsg(e.target.value)}
                    placeholder="Enter sample customer message..."
                    className={cn(CONSOLE_INPUT, "flex-1 px-3 py-1.5 text-xs")}
                  />
                  <button
                    type="button"
                    disabled={tplBusy}
                    onClick={() => void handleDryRun()}
                    className={CONSOLE_BTN_SECONDARY}
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Run dry run</span>
                  </button>
                </div>
                <label className="flex items-center gap-2 text-[11px] text-ink-muted cursor-pointer">
                  <input
                    type="checkbox"
                    checked={simOutsideHours}
                    onChange={(e) => setSimOutsideHours(e.target.checked)}
                    className="accent-action-hover"
                  />
                  <span>Simulate message arriving outside business hours</span>
                </label>

                {dryRunResult && (
                  <div className="rounded-lg border border-divider bg-surface p-3 space-y-1.5 text-[11px]">
                    <div className="flex items-center gap-2 font-medium text-ink">
                      <CheckCircle2
                        className={cn(
                          "w-3.5 h-3.5",
                          dryRunResult.wouldTrigger ? "text-selected" : "text-amber-300"
                        )}
                      />
                      <span>
                        {dryRunResult.wouldTrigger
                          ? "Trigger & conditions passed — planned actions:"
                          : "Did not trigger for this sample message"}
                      </span>
                    </div>
                    {Array.isArray(dryRunResult.conditionResults) &&
                      dryRunResult.conditionResults.map((c: any, idx: number) => (
                        <p key={idx} className="text-ink-muted">
                          Condition ({c.nodeType}): {c.detail}
                        </p>
                      ))}
                    {Array.isArray(dryRunResult.simulatedActions) &&
                      dryRunResult.simulatedActions.map((a: any, idx: number) => (
                        <p key={idx} className="text-selected">
                          • Action ({a.nodeType}): {a.summary}
                        </p>
                      ))}
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-divider pt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-ink-muted">
                Saved as <strong>inactive</strong> first so you can activate explicitly when ready.
              </span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setPreviewTpl(null)} className={CONSOLE_BTN_SECONDARY}>
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={tplBusy || !tplCustomName.trim()}
                  onClick={() => void handleInstallInactive()}
                  className={CONSOLE_BTN_PRIMARY}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Save inactive draft</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
