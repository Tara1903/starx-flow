import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Cpu, Database, Target, BarChart3, Terminal, Plus, Trash2,
  CheckCircle2, Clock, ShieldCheck, TrendingUp, Activity, Play,
  Search, Info, X, RefreshCw, Sparkles
} from "lucide-react";
import { useBusinessStore } from "../../store/businessStore";
import { crmFetch } from "../../lib/crm/crmApi";
import { cn } from "../../lib/utils";
import {
  CONSOLE_PANEL,
  CONSOLE_SUBCARD,
  CONSOLE_INPUT,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_BTN_DANGER,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_WARN,
  CONSOLE_BADGE_MUTED,
  CONSOLE_HEADING,
  CONSOLE_SECTION_TITLE,
} from "../../lib/consoleSurface";

export function BusinessOSSection() {
  const {
    businessMemories,
    businessGoals,
    fetchBusinessMemories,
    addBusinessMemory,
    deleteBusinessMemory,
    fetchBusinessGoals,
    addBusinessGoal,
    updateBusinessGoal,
    deleteBusinessGoal,
  } = useBusinessStore();

  const [activeTab, setActiveTab] = useState<"cockpit" | "memory" | "goals" | "forecasting" | "logs">("cockpit");

  const [memorySearch, setMemorySearch] = useState("");
  const [memoryCategory, setMemoryCategory] = useState<"all" | "general" | "faq" | "policy" | "hours">("all");
  const [isAddMemoryOpen, setIsAddMemoryOpen] = useState(false);
  const [newMemoryKey, setNewMemoryKey] = useState("");
  const [newMemoryValue, setNewMemoryValue] = useState("");
  const [newMemoryCat, setNewMemoryCat] = useState<"general" | "faq" | "policy" | "hours">("general");

  const [isAddGoalOpen, setIsAddGoalOpen] = useState(false);
  const [newGoalTitle, setNewGoalTitle] = useState("");
  const [newGoalDesc, setNewGoalDesc] = useState("");
  const [newGoalTarget, setNewGoalTarget] = useState(0);
  const [newGoalCurrent, setNewGoalCurrent] = useState(0);
  const [newGoalUnit, setNewGoalUnit] = useState<"bookings" | "hours" | "percent" | "usd" | "count">("count");
  const [newGoalDate, setNewGoalDate] = useState("");

  const [autonomyMode, setAutonomyMode] = useState<"max" | "human">("max");
  const [leadEnrichment, setLeadEnrichment] = useState(true);
  const [selfTuning, setSelfTuning] = useState(false);

  const [growthModel, setGrowthModel] = useState<"conservative" | "linear" | "exponential">("linear");
  const [leadInflow, setLeadInflow] = useState(25);
  const [runningJobs, setRunningJobs] = useState(false);
  const [jobNotice, setJobNotice] = useState<string | null>(null);

  const [runLoopLogs, setRunLoopLogs] = useState<
    { id: string; time: string; module: string; message: string; type: "success" | "info" | "warning" }[]
  >([]);
  const [liveOpsSummary, setLiveOpsSummary] = useState<{
    totalLeads: number;
    upcomingBookings: number;
    openTasks: number;
    activeSequences: number;
    totalAiRuns: number;
  } | null>(null);

  const loadLiveTelemetry = async () => {
    const [analyticsRes, profileRes] = await Promise.all([
      crmFetch<{
        recentLogs?: typeof runLoopLogs;
        aiTelemetry?: { totalRuns?: number };
        operations?: { openTasks?: number; activeSequenceEnrollments?: number };
        revenueAndCrm?: { totalLeads?: number; upcomingBookings?: number };
      }>("/api/analytics/summary"),
      crmFetch<{
        profile?: { autonomyMode?: "max" | "human"; leadEnrichment?: boolean; selfTuning?: boolean };
      }>("/api/settings/profile"),
    ]);
    if (analyticsRes.ok && analyticsRes.data) {
      if (Array.isArray(analyticsRes.data.recentLogs)) {
        setRunLoopLogs(analyticsRes.data.recentLogs);
      }
      setLiveOpsSummary({
        totalLeads: analyticsRes.data.revenueAndCrm?.totalLeads ?? 0,
        upcomingBookings: analyticsRes.data.revenueAndCrm?.upcomingBookings ?? 0,
        openTasks: analyticsRes.data.operations?.openTasks ?? 0,
        activeSequences: analyticsRes.data.operations?.activeSequenceEnrollments ?? 0,
        totalAiRuns: analyticsRes.data.aiTelemetry?.totalRuns ?? 0,
      });
    }
    if (profileRes.ok && profileRes.data?.profile) {
      if (profileRes.data.profile.autonomyMode) setAutonomyMode(profileRes.data.profile.autonomyMode);
      if (typeof profileRes.data.profile.leadEnrichment === "boolean") {
        setLeadEnrichment(profileRes.data.profile.leadEnrichment);
      }
      if (typeof profileRes.data.profile.selfTuning === "boolean") {
        setSelfTuning(profileRes.data.profile.selfTuning);
      }
    }
  };

  useEffect(() => {
    fetchBusinessMemories();
    fetchBusinessGoals();
    loadLiveTelemetry();
  }, [fetchBusinessMemories, fetchBusinessGoals]);

  const updateOperatingSetting = async (patch: {
    autonomyMode?: "max" | "human";
    leadEnrichment?: boolean;
    selfTuning?: boolean;
  }) => {
    if (patch.autonomyMode !== undefined) setAutonomyMode(patch.autonomyMode);
    if (patch.leadEnrichment !== undefined) setLeadEnrichment(patch.leadEnrichment);
    if (patch.selfTuning !== undefined) setSelfTuning(patch.selfTuning);
    await crmFetch("/api/settings/profile", {
      method: "PUT",
      body: JSON.stringify(patch),
    });
  };

  const handleRunDueJobs = async () => {
    setRunningJobs(true);
    setJobNotice(null);
    const res = await crmFetch<{ processed?: number; succeeded?: number; failed?: number }>("/api/jobs/run", {
      method: "POST",
      body: JSON.stringify({ batchSize: 25 }),
    });
    if (res.ok && res.data) {
      setJobNotice(`Processed ${res.data.processed ?? 0} due jobs (${res.data.succeeded ?? 0} succeeded).`);
      await loadLiveTelemetry();
    } else {
      setJobNotice(res.error || "Admin permissions required to process background queue.");
    }
    setRunningJobs(false);
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemoryKey || !newMemoryValue) return;

    await addBusinessMemory({
      key: newMemoryKey,
      value: newMemoryValue,
      category: newMemoryCat,
    });

    setNewMemoryKey("");
    setNewMemoryValue("");
    setIsAddMemoryOpen(false);
  };

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGoalTitle || newGoalTarget <= 0) return;

    await addBusinessGoal({
      title: newGoalTitle,
      description: newGoalDesc,
      targetValue: newGoalTarget,
      currentValue: newGoalCurrent,
      unit: newGoalUnit,
      targetDate: newGoalDate ? new Date(newGoalDate).toISOString() : null,
    });

    setNewGoalTitle("");
    setNewGoalDesc("");
    setNewGoalTarget(0);
    setNewGoalCurrent(0);
    setNewGoalDate("");
    setIsAddGoalOpen(false);
  };

  const handleIncrementGoal = async (id: string) => {
    const goal = businessGoals.find((g) => g.id === id);
    if (!goal) return;

    const nextVal = Math.min(goal.targetValue, goal.currentValue + 1);
    const isCompleted = nextVal === goal.targetValue;

    await updateBusinessGoal(id, {
      currentValue: nextVal,
      status: isCompleted ? "achieved" : "active",
    });
  };

  const filteredMemories = businessMemories.filter((m) => {
    const matchesSearch =
      m.key.toLowerCase().includes(memorySearch.toLowerCase()) ||
      m.value.toLowerCase().includes(memorySearch.toLowerCase());
    const matchesCategory = memoryCategory === "all" ? true : m.category === memoryCategory;
    return matchesSearch && matchesCategory;
  });

  const achievedGoalsCount = businessGoals.filter((g) => g.status === "achieved" || (g.targetValue > 0 && g.currentValue >= g.targetValue)).length;
  const activeGoalsCount = Math.max(0, businessGoals.length - achievedGoalsCount);
  const avgGoalProgress =
    businessGoals.length > 0
      ? Math.round(
          businessGoals.reduce(
            (sum, g) => sum + (g.targetValue > 0 ? Math.min(100, (g.currentValue / g.targetValue) * 100) : 0),
            0
          ) / businessGoals.length
        )
      : 0;
  const memoryCoveragePct = Math.min(100, businessMemories.length * 10);

  const renderForecastingChart = () => {
    const pointsCount = 6;
    const padding = 40;
    const width = 600;
    const height = 180;
    const inflowMult = leadInflow / 25;

    const data: number[] = [];
    for (let i = 0; i < pointsCount; i++) {
      let val = 0;
      if (growthModel === "conservative") {
        val = 10 + i * 8 * inflowMult;
      } else if (growthModel === "linear") {
        val = 10 + i * 15 * inflowMult;
      } else {
        val = 10 + Math.pow(i, 1.8) * 12 * inflowMult;
      }
      data.push(val);
    }

    const maxVal = Math.max(...data);
    const coords = data.map((val, i) => {
      const x = padding + (i / (pointsCount - 1)) * (width - padding * 2);
      const y = height - padding - (val / (maxVal || 1)) * (height - padding * 2);
      return { x, y, val };
    });

    const pathD = `M ${coords[0].x} ${coords[0].y} ` + coords.slice(1).map((c) => `L ${c.x} ${c.y}`).join(" ");

    return (
      <div className="space-y-4">
        <div className={cn(CONSOLE_SUBCARD, "p-4 select-none")}>
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
            {Array.from({ length: 4 }).map((_, idx) => {
              const y = padding + (idx / 3) * (height - padding * 2);
              return (
                <line
                  key={idx}
                  x1={padding}
                  y1={y}
                  x2={width - padding}
                  y2={y}
                  className="stroke-ink/[0.08] stroke-[1]"
                  strokeDasharray="4 4"
                />
              );
            })}

            <path
              d={pathD}
              fill="none"
              className="stroke-action-hover stroke-[2]"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            <path
              d={`${pathD} L ${coords[coords.length - 1].x} ${height - padding} L ${coords[0].x} ${height - padding} Z`}
              fill="url(#businessOsForecastGrad)"
              opacity="0.14"
            />

            <defs>
              <linearGradient id="businessOsForecastGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#34d399" />
                <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
              </linearGradient>
            </defs>

            {coords.map((c, i) => (
              <g key={i}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r="4"
                  className="fill-action-hover stroke-surface stroke-[2]"
                />
                <text
                  x={c.x}
                  y={c.y - 10}
                  textAnchor="middle"
                  className="fill-ink-secondary text-[10px]"
                >
                  {Math.round(c.val)}h
                </text>
                <text
                  x={c.x}
                  y={height - padding + 16}
                  textAnchor="middle"
                  className="fill-ink-muted text-[10px]"
                >
                  Wk {i + 1}
                </text>
              </g>
            ))}
          </svg>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted pt-2 border-t border-divider tabular-nums">
          <span>
            Modeled hours saved: <strong className="font-medium text-ink">{Math.round(data[data.length - 1])} hours</strong> over 6 weeks
          </span>
          <span>
            Projected labor value: <strong className="font-medium text-selected">${Math.round(data[data.length - 1] * 45)}</strong>
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col space-y-6 pb-16">
      <div
        role="note"
        className="rounded-xl border border-action/30 bg-selected-surface/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary"
      >
        <span>
          <strong className="text-ink">Business OS vs. Autopilot:</strong> Business memory and forecasting live here. Autonomous goals, approvals, and recovery loops have moved to the canonical Autopilot workspace.
        </span>
        <Link href="/dashboard/autopilot" className="font-semibold text-selected hover:underline whitespace-nowrap">
          Open Autopilot →
        </Link>
      </div>
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-divider pb-4">
        <div>
          <h2 className={CONSOLE_HEADING}>Business OS</h2>
          <p className="text-xs text-ink-muted mt-1">
            Manage shared business rules, operational targets, and automation run logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 bg-canvas-alt border border-divider p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab("cockpit")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                activeTab === "cockpit"
                  ? "bg-raised text-ink border border-divider"
                  : "text-ink-muted hover:text-ink"
              )}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>Cockpit</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("memory")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                activeTab === "memory"
                  ? "bg-raised text-ink border border-divider"
                  : "text-ink-muted hover:text-ink"
              )}
            >
              <Database className="w-3.5 h-3.5" />
              <span>Business memory</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("goals")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                activeTab === "goals"
                  ? "bg-raised text-ink border border-divider"
                  : "text-ink-muted hover:text-ink"
              )}
            >
              <Target className="w-3.5 h-3.5" />
              <span>Goals</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("forecasting")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                activeTab === "forecasting"
                  ? "bg-raised text-ink border border-divider"
                  : "text-ink-muted hover:text-ink"
              )}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Forecast</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("logs")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                activeTab === "logs"
                  ? "bg-raised text-ink border border-divider"
                  : "text-ink-muted hover:text-ink"
              )}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Run loop</span>
            </button>
          </div>

          {activeTab === "memory" && (
            <button
              type="button"
              onClick={() => setIsAddMemoryOpen(true)}
              className={CONSOLE_BTN_PRIMARY}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New rule</span>
            </button>
          )}

          {activeTab === "goals" && (
            <button
              type="button"
              onClick={() => setIsAddGoalOpen(true)}
              className={CONSOLE_BTN_PRIMARY}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create goal</span>
            </button>
          )}

          {activeTab === "logs" && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={loadLiveTelemetry}
                className={CONSOLE_BTN_SECONDARY}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await crmFetch<{ success: boolean; result?: { queued: number; candidatesChecked: number; withoutConsent: number } }>(
                    "/api/automation/recovery",
                    { method: "POST", body: JSON.stringify({ mode: "winback_sweep" }) }
                  );
                  if (res.ok && res.data?.result) {
                    setJobNotice(
                      `Win-back sweep checked ${res.data.result.candidatesChecked} dormant leads, skipped ${res.data.result.withoutConsent} without marketing consent, and queued ${res.data.result.queued} reactivation jobs.`
                    );
                  } else {
                    setJobNotice(res.error || 'Win-back sweep could not be completed.');
                  }
                }}
                className={CONSOLE_BTN_SECONDARY}
              >
                <Sparkles className="w-3.5 h-3.5 text-action-hover" />
                <span>Win-back sweep</span>
              </button>
              <button
                type="button"
                onClick={handleRunDueJobs}
                disabled={runningJobs}
                className={CONSOLE_BTN_PRIMARY}
              >
                <Play className="w-3.5 h-3.5" />
                <span>{runningJobs ? "Processing..." : "Process due jobs"}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* TAB 1: COCKPIT */}
      {activeTab === "cockpit" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Autonomy Mode */}
            <div className={cn(CONSOLE_PANEL, "space-y-4 flex flex-col justify-between")}>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-ink-muted">Autonomy mode</span>
                  <span className={autonomyMode === "max" ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_WARN}>
                    {autonomyMode === "max" ? "Autonomous" : "Co-pilot"}
                  </span>
                </div>
                <h4 className="text-sm font-medium text-ink">
                  {autonomyMode === "max" ? "Full dispatch automation" : "Human approval required"}
                </h4>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  {autonomyMode === "max"
                    ? "Agents respond to inbound inquiries and reserve calendar slots automatically."
                    : "Agents draft responses and require team sign-off before sending."}
                </p>
              </div>
              <div className="pt-3 border-t border-divider flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateOperatingSetting({ autonomyMode: "max" })}
                  className={cn(
                    "flex-1 text-xs font-medium py-1.5 rounded-lg border transition-colors cursor-pointer",
                    autonomyMode === "max"
                      ? "bg-ink text-on-action border-divider"
                      : "bg-surface text-ink-secondary border-divider hover:text-ink"
                  )}
                >
                  Autonomous
                </button>
                <button
                  type="button"
                  onClick={() => updateOperatingSetting({ autonomyMode: "human" })}
                  className={cn(
                    "flex-1 text-xs font-medium py-1.5 rounded-lg border transition-colors cursor-pointer",
                    autonomyMode === "human"
                      ? "bg-ink text-on-action border-divider"
                      : "bg-surface text-ink-secondary border-divider hover:text-ink"
                  )}
                >
                  Co-pilot
                </button>
              </div>
            </div>

            {/* Real Workspace State */}
            <div className={cn(CONSOLE_PANEL, "space-y-4")}>
              <span className="text-xs font-medium text-ink-muted block">Knowledge & target coverage</span>
              <div className="space-y-3.5 tabular-nums">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-ink-secondary">Goal completion</span>
                    <span className="text-ink font-medium">{avgGoalProgress}%</span>
                  </div>
                  <div className="w-full bg-surface h-1.5 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${avgGoalProgress}%` }}
                      className="bg-action-hover h-full transition-all duration-300"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-ink-secondary">Memory footprint ({businessMemories.length} rules)</span>
                    <span className="text-ink font-medium">{businessMemories.length * 4} KB</span>
                  </div>
                  <div className="w-full bg-surface h-1.5 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${memoryCoveragePct}%` }}
                      className="bg-ink-secondary h-full transition-all duration-300"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Governance Switches */}
            <div className={cn(CONSOLE_PANEL, "space-y-3.5")}>
              <span className="text-xs font-medium text-ink-muted block">Operating rules</span>

              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span className="text-ink-secondary flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-action-hover" />
                  <span>Dynamic CRM enrichment</span>
                </span>
                <input
                  type="checkbox"
                  checked={leadEnrichment}
                  onChange={(e) => updateOperatingSetting({ leadEnrichment: e.target.checked })}
                  className="w-4 h-4 accent-action-hover cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span className="text-ink-secondary flex items-center gap-2">
                  <Activity className="w-3.5 h-3.5 text-ink-secondary" />
                  <span>Self-tuning agent prompts</span>
                </span>
                <input
                  type="checkbox"
                  checked={selfTuning}
                  onChange={(e) => updateOperatingSetting({ selfTuning: e.target.checked })}
                  className="w-4 h-4 accent-action-hover cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* Real Inventory Summary */}
          <div className={cn(CONSOLE_PANEL, "space-y-4")}>
            <div className="flex items-center justify-between pb-3 border-b border-divider">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-action-hover" />
                <h4 className={CONSOLE_SECTION_TITLE}>Operating state overview</h4>
              </div>
              <span className={CONSOLE_BADGE_LIVE}>Workspace active</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 tabular-nums">
              <div className={cn(CONSOLE_SUBCARD, "p-3.5 flex flex-col justify-between space-y-1")}>
                <span className="text-xs text-ink-muted">CRM contacts</span>
                <span className="text-lg font-semibold text-ink">
                  {liveOpsSummary ? liveOpsSummary.totalLeads : "—"}
                </span>
              </div>

              <div className={cn(CONSOLE_SUBCARD, "p-3.5 flex flex-col justify-between space-y-1")}>
                <span className="text-xs text-ink-muted">Upcoming bookings</span>
                <span className="text-lg font-semibold text-ink">
                  {liveOpsSummary ? liveOpsSummary.upcomingBookings : "—"}
                </span>
              </div>

              <div className={cn(CONSOLE_SUBCARD, "p-3.5 flex flex-col justify-between space-y-1")}>
                <span className="text-xs text-ink-muted">Active sequences & AI runs</span>
                <span className="text-lg font-semibold text-ink">
                  {liveOpsSummary
                    ? `${liveOpsSummary.activeSequences} seq · ${liveOpsSummary.totalAiRuns} runs`
                    : "—"}
                </span>
              </div>

              <div className={cn(CONSOLE_SUBCARD, "p-3.5 flex flex-col justify-between space-y-1")}>
                <span className="text-xs text-ink-muted">Goals & rules</span>
                <span className="text-lg font-semibold text-ink">
                  {activeGoalsCount} active · {businessMemories.length} rules
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BUSINESS MEMORY */}
      {activeTab === "memory" && (
        <div className="space-y-4">
          <div className={cn(CONSOLE_PANEL, "flex flex-col md:flex-row items-center justify-between gap-3")}>
            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search policies, hours, FAQs..."
                value={memorySearch}
                onChange={(e) => setMemorySearch(e.target.value)}
                className={cn(CONSOLE_INPUT, "w-full pl-9 pr-4 py-2 text-xs")}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(["all", "hours", "policy", "faq"] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setMemoryCategory(cat)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg border font-medium transition-colors cursor-pointer capitalize",
                    memoryCategory === cat
                      ? "bg-raised text-ink border-divider/15"
                      : "bg-surface border-divider text-ink-muted hover:text-ink"
                  )}
                >
                  {cat === "all" ? "All rules" : cat === "faq" ? "FAQ" : cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredMemories.map((mem) => (
              <div key={mem.id} className={cn(CONSOLE_PANEL, "flex flex-col justify-between space-y-3 group")}>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={cn(CONSOLE_BADGE_MUTED, "capitalize")}>{mem.category}</span>
                    <button
                      type="button"
                      onClick={() => deleteBusinessMemory(mem.id)}
                      className="opacity-70 hover:opacity-100 p-1.5 rounded-md hover:bg-state-error/10 text-ink-muted hover:text-state-error-ink transition-colors cursor-pointer"
                      aria-label="Remove rule"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <h4 className="text-xs font-mono text-selected">{mem.key}</h4>
                  <p className="text-xs text-ink-secondary leading-relaxed">{mem.value}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: GOALS */}
      {activeTab === "goals" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {businessGoals.map((goal) => {
            const progress = goal.targetValue > 0 ? Math.min(100, (goal.currentValue / goal.targetValue) * 100) : 0;
            const isCompleted = goal.status === "achieved" || progress >= 100;

            return (
              <div key={goal.id} className={cn(CONSOLE_PANEL, "space-y-4 flex flex-col justify-between group")}>
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-medium text-ink flex items-center gap-1.5">
                        <span>{goal.title}</span>
                        {isCompleted && <CheckCircle2 className="w-4 h-4 text-selected" />}
                      </h4>
                      <p className="text-xs text-ink-muted mt-0.5 leading-normal">{goal.description}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => deleteBusinessGoal(goal.id)}
                      className="opacity-70 hover:opacity-100 p-1 rounded-md hover:bg-state-error/10 text-ink-muted hover:text-state-error-ink transition-colors cursor-pointer"
                      aria-label="Remove goal"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1.5 pt-2 tabular-nums">
                    <div className="flex items-end justify-between text-xs">
                      <span className="text-ink-secondary">Progress</span>
                      <span className={cn("font-medium", isCompleted ? "text-selected" : "text-ink")}>
                        {goal.currentValue} / {goal.targetValue} <span className="text-ink-muted">{goal.unit}</span>
                      </span>
                    </div>

                    <div className="w-full bg-surface h-2 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${progress}%` }}
                        className={cn("h-full transition-all duration-300", isCompleted ? "bg-action-hover" : "bg-ink-secondary")}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-divider flex items-center justify-between tabular-nums">
                  <span className="text-xs text-ink-muted flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Target: {goal.targetDate ? new Date(goal.targetDate).toLocaleDateString() : "None"}</span>
                  </span>

                  {!isCompleted && (
                    <button
                      type="button"
                      onClick={() => handleIncrementGoal(goal.id)}
                      className={cn(CONSOLE_BTN_PRIMARY, "px-3 py-1 text-xs")}
                    >
                      Increment
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 4: FORECAST */}
      {activeTab === "forecasting" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className={cn(CONSOLE_PANEL, "lg:col-span-8 p-6 space-y-5")}>
            <div>
              <h3 className={cn(CONSOLE_SECTION_TITLE, "flex items-center gap-2")}>
                <TrendingUp className="w-4 h-4 text-action-hover" />
                <span>Workload & time-savings projection</span>
              </h3>
              <p className="text-xs text-ink-muted mt-1">
                Scenario model based on your weekly lead volume assumption and curve shape.
              </p>
            </div>

            {renderForecastingChart()}
          </div>

          <div className={cn(CONSOLE_PANEL, "lg:col-span-4 space-y-4")}>
            <span className="text-xs font-medium text-ink-muted block">Model parameters</span>

            <div className="space-y-1.5">
              <span className="block text-xs text-ink-secondary">Growth curve</span>
              <div className={cn(CONSOLE_SUBCARD, "flex flex-col gap-1 p-1")}>
                {(
                  [
                    { id: "conservative", label: "Conservative" },
                    { id: "linear", label: "Linear growth" },
                    { id: "exponential", label: "Accelerated expansion" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setGrowthModel(item.id)}
                    className={cn(
                      "text-xs font-medium py-1.5 rounded-lg transition-colors text-left px-3 cursor-pointer",
                      growthModel === item.id ? "bg-raised text-action-hover" : "text-ink-muted hover:text-ink"
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 tabular-nums">
              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-secondary">Weekly lead inflow</span>
                <span className="text-ink font-medium">{leadInflow} leads / wk</span>
              </div>
              <input
                type="range"
                min="10"
                max="100"
                step="5"
                value={leadInflow}
                onChange={(e) => setLeadInflow(parseInt(e.target.value, 10))}
                className="w-full accent-action-hover bg-surface h-1 rounded-lg cursor-pointer"
              />
            </div>

            <p className="text-xs text-ink-muted leading-relaxed">
              Interactive projection only; actual ROI depends on response latency and calendar fill rate.
            </p>
          </div>
        </div>
      )}

      {/* TAB 5: AUTONOMOUS RUN LOOP */}
      {activeTab === "logs" && (
        <div className={cn(CONSOLE_PANEL, "p-6 space-y-5")}>
          <div>
            <h3 className={cn(CONSOLE_SECTION_TITLE, "flex items-center gap-2")}>
              <Terminal className="w-4 h-4 text-action-hover" />
              <span>Run loop log</span>
            </h3>
            <p className="text-xs text-ink-muted mt-1">
              Recent autonomous triage and calendar handoff events.
            </p>
          </div>

          <div className={cn(CONSOLE_SUBCARD, "p-4 font-mono text-xs h-[340px] overflow-y-auto space-y-2.5 console-scroll tabular-nums")}>
            {runLoopLogs.length === 0 ? (
              <div className="h-full flex items-center justify-center text-ink-muted font-sans">
                No live execution logs recorded yet. Inbound conversations, workflows, and scheduled jobs appear here in real time.
              </div>
            ) : (
              runLoopLogs.map((log) => (
                <div key={log.id} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="text-ink-muted shrink-0">[{log.time}]</span>
                  <span className="text-selected shrink-0">[{log.module}]</span>
                  <span className="text-ink-secondary">{log.message}</span>
                </div>
              ))
            )}
          </div>

          <div className={cn(CONSOLE_SUBCARD, "flex items-center gap-2 text-xs text-ink-secondary p-3")}>
            <Info className="w-4 h-4 text-action-hover shrink-0" />
            <span>
              {jobNotice ||
                'Logs stream directly from execution_logs and ai_intelligence_traces. Click "Process due jobs" to sweep scheduled reminders and CRM drip sequences.'}
            </span>
          </div>
        </div>
      )}

      {/* MODAL: ADD BUSINESS MEMORY */}
      {isAddMemoryOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-surface border border-divider/[0.12] rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-divider flex items-center justify-between">
              <h3 className={CONSOLE_SECTION_TITLE}>Add workspace rule</h3>
              <button
                type="button"
                onClick={() => setIsAddMemoryOpen(false)}
                className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-raised cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddMemory} className="p-5 space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="block text-ink-secondary font-medium">Category</label>
                <select
                  value={newMemoryCat}
                  onChange={(e: any) => setNewMemoryCat(e.target.value)}
                  className={cn(CONSOLE_INPUT, "w-full p-2.5")}
                >
                  <option value="general">General guideline</option>
                  <option value="hours">Hours of operation</option>
                  <option value="policy">Cancellation policy</option>
                  <option value="faq">FAQ detail</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-ink-secondary font-medium">Rule key</label>
                <input
                  type="text"
                  placeholder="e.g. holiday_schedule"
                  value={newMemoryKey}
                  onChange={(e) => setNewMemoryKey(e.target.value)}
                  required
                  className={cn(CONSOLE_INPUT, "w-full p-2.5 font-mono")}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-ink-secondary font-medium">Rule instructions</label>
                <textarea
                  rows={4}
                  placeholder="Instructions or business policy details for AI agents..."
                  value={newMemoryValue}
                  onChange={(e) => setNewMemoryValue(e.target.value)}
                  required
                  className={cn(CONSOLE_INPUT, "w-full p-2.5 resize-none")}
                />
              </div>

              <button type="submit" className={cn(CONSOLE_BTN_PRIMARY, "w-full py-2.5")}>
                Save rule
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD GOAL */}
      {isAddGoalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-surface border border-divider/[0.12] rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-divider flex items-center justify-between">
              <h3 className={CONSOLE_SECTION_TITLE}>Create target goal</h3>
              <button
                type="button"
                onClick={() => setIsAddGoalOpen(false)}
                className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-raised cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddGoal} className="p-5 space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="block text-ink-secondary font-medium">Goal title</label>
                <input
                  type="text"
                  placeholder="e.g. Monthly bookings target"
                  value={newGoalTitle}
                  onChange={(e) => setNewGoalTitle(e.target.value)}
                  required
                  className={cn(CONSOLE_INPUT, "w-full p-2.5")}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-ink-secondary font-medium">Description</label>
                <input
                  type="text"
                  placeholder="Optional context..."
                  value={newGoalDesc}
                  onChange={(e) => setNewGoalDesc(e.target.value)}
                  className={cn(CONSOLE_INPUT, "w-full p-2.5")}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-ink-secondary font-medium">Target value</label>
                  <input
                    type="number"
                    min="1"
                    value={newGoalTarget}
                    onChange={(e) => setNewGoalTarget(parseInt(e.target.value, 10) || 0)}
                    required
                    className={cn(CONSOLE_INPUT, "w-full p-2.5 tabular-nums")}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-ink-secondary font-medium">Unit</label>
                  <select
                    value={newGoalUnit}
                    onChange={(e: any) => setNewGoalUnit(e.target.value)}
                    className={cn(CONSOLE_INPUT, "w-full p-2.5")}
                  >
                    <option value="count">Count</option>
                    <option value="bookings">Bookings</option>
                    <option value="hours">Hours saved</option>
                    <option value="percent">Percent (%)</option>
                    <option value="usd">Revenue (USD)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-ink-secondary font-medium">Starting value</label>
                  <input
                    type="number"
                    min="0"
                    value={newGoalCurrent}
                    onChange={(e) => setNewGoalCurrent(parseInt(e.target.value, 10) || 0)}
                    className={cn(CONSOLE_INPUT, "w-full p-2.5 tabular-nums")}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-ink-secondary font-medium">Target date</label>
                  <input
                    type="date"
                    value={newGoalDate}
                    onChange={(e) => setNewGoalDate(e.target.value)}
                    className={cn(CONSOLE_INPUT, "w-full p-2")}
                  />
                </div>
              </div>

              <button type="submit" className={cn(CONSOLE_BTN_PRIMARY, "w-full py-2.5")}>
                Save goal
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
