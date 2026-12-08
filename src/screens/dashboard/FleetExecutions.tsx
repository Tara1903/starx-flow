"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { RefreshCw, X } from "lucide-react";
import { crmFetch } from "../../lib/crm/crmApi";
import { cn } from "../../lib/utils";
import type { Agent } from "../../store/authStore";
import {
  CONSOLE_BADGE_DANGER,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BTN_DANGER,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_INPUT,
  CONSOLE_PANEL,
  CONSOLE_SECTION_TITLE,
  CONSOLE_SUBCARD,
} from "../../lib/consoleSurface";

type ExecutionStatus = "queued" | "scheduled" | "running" | "waiting_for_approval" |
  "retry_scheduled" | "cancellation_requested" | "cancelled" | "completed" | "failed" | "timed_out" | "expired";

const STATUS_LABEL: Record<ExecutionStatus, string> = {
  queued: "Queued",
  scheduled: "Scheduled",
  running: "Running",
  waiting_for_approval: "Waiting for approval",
  retry_scheduled: "Retry scheduled",
  cancellation_requested: "Cancellation requested",
  cancelled: "Cancelled",
  completed: "Completed",
  failed: "Failed",
  timed_out: "Timed out",
  expired: "Expired",
};

interface FleetAttempt {
  attempt: number;
  status: string;
  started_at?: string | null;
  completed_at?: string | null;
  error?: string | null;
}

export interface FleetJob {
  id: string;
  target_id: string;
  status: "pending" | "processing" | "completed" | "failed" | "cancelled";
  display_status: ExecutionStatus;
  scheduled_for: string;
  started_at?: string | null;
  completed_at?: string | null;
  cancellation_requested_at?: string | null;
  approval_status?: string | null;
  approval_expires_at?: string | null;
  duration_ms?: number | null;
  attempts: number;
  max_attempts: number;
  last_error?: string | null;
  trigger?: string;
  provider?: string | null;
  model?: string | null;
  estimated_cost_usd?: number | null;
  execution_mode?: string | null;
  reply?: string | null;
  payload?: { message?: string };
  tool_executions?: Array<{ tool: string; success: boolean }>;
  attemptHistory?: FleetAttempt[];
  canCancel?: boolean;
  canRetry?: boolean;
  canApprove?: boolean;
}

interface FleetJobsResponse {
  jobs: FleetJob[];
  workspaceStopped: boolean;
  canManage: boolean;
  overview?: {
    queued: number;
    scheduled: number;
    running: number;
    completed: number;
    failed: number;
    pendingApprovals: number;
  };
}

type ExecutionAction = "cancel" | "retry" | "approve" | "reject";
type FleetAction = { executionId: string; action: ExecutionAction } |
  { agentId?: string; action: "stop" | "clear_stop" };

const ACTION_INFO: Record<ExecutionAction, { question: string; complete: string }> = {
  cancel: { question: "Request cancellation? A running operation may finish before it can stop.", complete: "Cancellation recorded." },
  retry: { question: "Queue a retry for this execution?", complete: "Retry queued." },
  approve: { question: "Approve this draft and complete the internal execution?", complete: "Draft approved." },
  reject: { question: "Reject this draft and close the pending approval?", complete: "Draft rejected." },
};

const ACTIVE_POLL_MS = 5000;
const MAX_POLL_REQUESTS = 12;

function shouldPoll(job: FleetJob, workspaceStopped: boolean) {
  const status = executionStatus(job);
  return status === "running" || status === "cancellation_requested" || (!workspaceStopped && job.status === "pending" &&
    status !== "waiting_for_approval" &&
    Date.parse(job.scheduled_for) <= Date.now() + ACTIVE_POLL_MS * MAX_POLL_REQUESTS);
}

export function useFleetJobs(active: boolean, agentId?: string) {
  const [data, setData] = useState<FleetJobsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshIndex, setRefreshIndex] = useState(0);
  const refresh = useCallback(() => setRefreshIndex((index) => index + 1), []);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const filter = agentId ? `?agentId=${encodeURIComponent(agentId)}` : "";
    let timeout: number | undefined;
    let polls = 0;
    setLoading(true);
    setError(null);

    const load = async () => {
      const result = await crmFetch<FleetJobsResponse>(`/api/agents/jobs${filter}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setLoading(false);
      if (!result.ok || !result.data) {
        setError(result.error || "Could not load Fleet executions.");
        setData(null);
        return;
      }
      setData(result.data);
      if (polls < MAX_POLL_REQUESTS && document.visibilityState === "visible" &&
          result.data.jobs.some((job) => shouldPoll(job, result.data!.workspaceStopped))) {
        polls += 1;
        timeout = window.setTimeout(load, ACTIVE_POLL_MS);
      }
    };

    void load();
    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [active, agentId, refreshIndex]);

  return { data, loading, error, refresh };
}

export function fleetAction(action: FleetAction) {
  return crmFetch<{ success: boolean }>("/api/agents/jobs", {
    method: "PATCH",
    body: JSON.stringify(action),
  });
}

function displayDate(date?: string | null) {
  return date ? new Date(date).toLocaleString() : "—";
}

function executionStatus(job: FleetJob): ExecutionStatus {
  if (job.display_status) return job.display_status;
  if (job.status === "processing") return "running";
  if (job.status !== "pending") return job.status;
  if (job.attempts > 0) return "retry_scheduled";
  return Date.parse(job.scheduled_for) > Date.now() ? "scheduled" : "queued";
}

function StatusBadge({ job }: { job: FleetJob }) {
  const status = executionStatus(job);
  const failed = status === "failed" || status === "timed_out" || status === "expired";
  const live = status === "completed" || status === "running";
  return <span className={failed ? CONSOLE_BADGE_DANGER : live ? CONSOLE_BADGE_LIVE : CONSOLE_BADGE_MUTED}>
    {STATUS_LABEL[status]}
  </span>;
}

function ExecutionDetail({ job }: { job: FleetJob }) {
  const fields = [
    ["Execution ID", job.id],
    ["Trigger", job.trigger?.replaceAll("_", " ") || "—"],
    ["Scheduled", displayDate(job.scheduled_for)],
    ["Started", displayDate(job.started_at)],
    ["Finished", displayDate(job.completed_at)],
    ["Duration", job.duration_ms == null ? "—" : `${(job.duration_ms / 1000).toLocaleString()} s`],
    ["Attempts", `${job.attempts}/${job.max_attempts}`],
    ["Provider", [job.provider, job.model].filter(Boolean).join(" · ") || "—"],
    ["Mode", job.execution_mode ? job.execution_mode.replaceAll("_", " ") : "live"],
    ["Est. Cost", job.estimated_cost_usd != null ? `$${job.estimated_cost_usd.toFixed(4)}` : "—"],
  ];
  return <div className="border-t border-divider mt-3 pt-3 space-y-3 select-text">
    <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
      {fields.map(([label, value]) => <div key={label} className="min-w-0">
        <dt className="text-ink-muted">{label}</dt>
        <dd className="mt-0.5 break-words text-ink">{value}</dd>
      </div>)}
    </dl>
    {job.cancellation_requested_at && <p className="text-xs text-ink-secondary">
      Cancellation requested at {displayDate(job.cancellation_requested_at)}.
    </p>}
    {job.approval_status && <p className="text-xs text-ink-secondary">
      Approval {job.approval_status.replaceAll("_", " ")}
      {job.approval_expires_at ? ` · expires ${displayDate(job.approval_expires_at)}` : ""}
    </p>}
    {job.last_error && <p className="text-xs text-state-error-ink">{job.last_error}</p>}
    {job.payload?.message && <div className="text-xs space-y-1">
      <p className="font-medium text-ink">Task</p>
      <p className="text-ink-secondary whitespace-pre-wrap break-words">{job.payload.message}</p>
    </div>}
    {job.reply && <div className="text-xs space-y-1">
      <p className="font-medium text-ink">{job.approval_status === "pending" ? "Draft for review" : "Result"}</p>
      <p className="text-ink-secondary whitespace-pre-wrap break-words">{job.reply}</p>
    </div>}
    {Boolean(job.tool_executions?.length) && <div className="text-xs space-y-1">
      <p className="font-medium text-ink">Tool outcomes</p>
      <ul className="text-ink-secondary list-disc ps-4">
        {job.tool_executions?.map(({ tool, success }, index) =>
          <li key={`${tool}-${index}`}>{tool} · {success ? "Succeeded" : "Blocked or failed"}</li>)}
      </ul>
    </div>}
    {Boolean(job.attemptHistory?.length) && <div className="text-xs space-y-1">
      <p className="font-medium text-ink">Attempt history</p>
      <ul className="text-ink-secondary list-disc ps-4">
        {job.attemptHistory?.map((attempt) => <li key={attempt.attempt}>
          Attempt {attempt.attempt} · {attempt.status.replaceAll("_", " ")}
          {attempt.started_at ? ` · ${displayDate(attempt.started_at)}` : ""}
          {attempt.completed_at ? ` → ${displayDate(attempt.completed_at)}` : ""}
          {attempt.error ? ` · ${attempt.error}` : ""}
        </li>)}
      </ul>
    </div>}
  </div>;
}

interface ExecutionHistoryProps {
  agents: Agent[];
  data: FleetJobsResponse | null;
  loading: boolean;
  error: string | null;
  agentId: string;
  setAgentId: (id: string) => void;
  refresh: () => void;
}

export function FleetExecutionHistory({ agents, data, loading, error, agentId, setAgentId, refresh }: ExecutionHistoryProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const openJob = data?.jobs.find((job) => job.id === openId);
  const updatedAt = openJob?.completed_at ?? openJob?.started_at ?? openJob?.scheduled_for;
  const status = openJob?.display_status;
  const [details, setDetails] = useState<FleetJob | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null);
  const agentNames = new Map(agents.map((agent) => [agent.id, agent.name]));

  useEffect(() => {
    if (!openId) return;
    const controller = new AbortController();
    setDetailError(null);
    void crmFetch<FleetJobsResponse>(`/api/agents/jobs?executionId=${encodeURIComponent(openId)}`, {
      cache: "no-store",
      signal: controller.signal,
    }).then((response) => {
      if (controller.signal.aborted) return;
      const detail = response.data?.jobs[0];
      if (response.ok && detail?.id === openId) setDetails(detail);
      else setDetailError(response.error || "Execution details are unavailable.");
    });
    return () => controller.abort();
  }, [openId, status, updatedAt]);

  const handleAction = async (job: FleetJob, action: ExecutionAction) => {
    if (busyJobId || !window.confirm(ACTION_INFO[action].question)) return;
    setBusyJobId(job.id);
    setFeedback(null);
    const result = await fleetAction({ executionId: job.id, action });
    setBusyJobId(null);
    setFeedback(result.ok ? { error: false, text: ACTION_INFO[action].complete }
      : { error: true, text: result.error || "The execution could not be updated." });
    if (action === "approve" || action === "reject") setDetails(null);
    refresh();
  };

  return <div className={cn(CONSOLE_PANEL, "space-y-4")}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className={CONSOLE_SECTION_TITLE}>Background executions</h3>
      <div className="flex flex-wrap items-center gap-2">
        <select className={cn(CONSOLE_INPUT, "px-3 py-2 text-xs")} aria-label="Filter executions by agent"
          value={agentId} onChange={(event) => { setAgentId(event.target.value); setOpenId(null); }}>
          <option value="">All agents</option>
          {agents.map((agent) => <option value={agent.id} key={agent.id}>{agent.name}</option>)}
        </select>
        <button type="button" onClick={refresh} disabled={loading} className={CONSOLE_BTN_SECONDARY}>
          <RefreshCw aria-hidden="true" className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> Refresh
        </button>
      </div>
    </div>
    {feedback && <p role={feedback.error ? "alert" : "status"} className={cn("text-xs", feedback.error ? "text-state-error-ink" : "text-selected")}>{feedback.text}</p>}
    {error && <p role="alert" className="text-xs text-state-error-ink">{error}</p>}
    {loading && <p role="status" className="text-xs text-ink-muted">Loading executions…</p>}
    {!loading && !error && !data?.jobs.length && <p className="text-xs text-ink-muted">No background executions recorded.</p>}
    {!loading && data?.jobs.map((job) => <article key={job.id} className={cn(CONSOLE_SUBCARD, "p-3") }>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-2 flex-1 text-xs min-w-0">
          <span className="text-ink font-medium">{agentNames.get(job.target_id) || "Archived agent"}</span>
          <StatusBadge job={job} />
          <span className="text-ink-muted">{displayDate(job.scheduled_for)}</span>
        </div>
        <button type="button" className={CONSOLE_BTN_SECONDARY} aria-expanded={job.id === openId}
          onClick={() => {
            setDetails(null);
            setDetailError(null);
            setOpenId((id) => id === job.id ? null : job.id);
          }}>{job.id === openId ? "Hide details" : "Details"}</button>
        {data.canManage && job.canCancel && <button type="button" className={CONSOLE_BTN_SECONDARY}
          disabled={busyJobId !== null} onClick={() => void handleAction(job, "cancel")}>Cancel</button>}
        {data.canManage && job.canRetry && <button type="button" className={CONSOLE_BTN_SECONDARY}
          disabled={busyJobId !== null} onClick={() => void handleAction(job, "retry")}>Retry</button>}
      </div>
      {job.id === openId && <>
        {detailError && <p className="text-xs text-state-error-ink mt-2" role="alert">{detailError}</p>}
        {!details && !detailError && <p className="text-xs text-ink-muted mt-2" role="status">Loading execution details…</p>}
        <ExecutionDetail job={details?.id === job.id ? { ...details, ...job, attemptHistory: details.attemptHistory, reply: details.reply } : job} />
        {data.canManage && details?.id === job.id && details.canApprove && job.canApprove &&
          <div className="flex items-center gap-2 mt-3">
            <button type="button" className={CONSOLE_BTN_PRIMARY} disabled={busyJobId !== null}
              onClick={() => void handleAction(job, "approve")}>Approve draft</button>
            <button type="button" className={CONSOLE_BTN_SECONDARY} disabled={busyJobId !== null}
              onClick={() => void handleAction(job, "reject")}>Reject draft</button>
          </div>}
      </>}
    </article>)}
  </div>;
}

interface FleetOverviewProps {
  agents: Agent[];
  data: FleetJobsResponse | null;
  loading: boolean;
  error: string | null;
  onStop: (stopped: boolean) => void;
  onRefresh: () => void;
  busy: boolean;
}

export function FleetOverview({ agents, data, loading, error, onStop, onRefresh, busy }: FleetOverviewProps) {
  const counts = [
    ["Configured agents", agents.length],
    ["Active agents", agents.filter((agent) => agent.isActive && agent.fleetStatus !== "paused" && !agent.stopped).length],
    ["Paused agents", agents.filter((agent) => agent.fleetStatus === "paused").length],
    ["Queued", data?.overview?.queued],
    ["Scheduled", data?.overview?.scheduled],
    ["Running", data?.overview?.running],
    ["Completed", data?.overview?.completed],
    ["Failed", data?.overview?.failed],
    ["Pending approvals", data?.overview?.pendingApprovals],
  ];
  return <div className={cn(CONSOLE_PANEL, "space-y-4")}>
    <div className="flex flex-wrap justify-between items-center gap-3">
      <h3 className={CONSOLE_SECTION_TITLE}>Fleet status</h3>
      <div className="flex flex-wrap items-center gap-2">
        {data && <span className={data.workspaceStopped ? CONSOLE_BADGE_DANGER : CONSOLE_BADGE_MUTED}>
          {data.workspaceStopped ? "Workspace emergency stop active" : "Workspace emergency stop clear"}
        </span>}
        <button type="button" className={CONSOLE_BTN_SECONDARY} disabled={loading} onClick={onRefresh}>
          <RefreshCw aria-hidden="true" className={cn("w-3.5 h-3.5", loading && "animate-spin")} /> Refresh
        </button>
        {data?.canManage && <button type="button" disabled={busy || loading}
          className={data.workspaceStopped ? CONSOLE_BTN_SECONDARY : cn(CONSOLE_BTN_DANGER, "disabled:opacity-45 disabled:cursor-not-allowed")}
          onClick={() => onStop(!data.workspaceStopped)}>
          {data.workspaceStopped ? "Clear workspace stop" : "Stop workspace Fleet"}
        </button>}
      </div>
    </div>
    {error && <p role="alert" className="text-xs text-state-error-ink">{error}</p>}
    {loading && !data && <p role="status" className="text-xs text-ink-muted">Loading Fleet status…</p>}
    {data?.canManage === false && <p className="text-xs text-ink-secondary">Workspace owners and admins can manage agents and executions.</p>}
    <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {counts.map(([label, count]) => <div key={label} className={cn(CONSOLE_SUBCARD, "p-3")}>
        <dt className="text-xs text-ink-muted">{label}</dt>
        <dd className="mt-1 text-lg font-semibold tabular-nums text-ink">{count ?? "—"}</dd>
      </div>)}
    </dl>
  </div>;
}

export function FleetRunDialog({ agent, onClose, onQueued }: {
  agent: Agent;
  onClose: () => void;
  onQueued: (id: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const request = useRef<{ signature: string; key: string } | null>(null);
  const submitting = useRef(false);
  const [task, setTask] = useState("");
  const [mode, setMode] = useState<"now" | "later">("now");
  const [scheduledTime, setScheduledTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current || !task.trim()) return;
    const date = mode === "later" ? new Date(scheduledTime) : null;
    if (date && (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now())) {
      setError("Choose a future time in your device’s timezone.");
      return;
    }
    const signature = JSON.stringify({ message: task.trim(), scheduledFor: date?.toISOString() });
    if (request.current?.signature !== signature) request.current = { signature, key: crypto.randomUUID() };
    submitting.current = true;
    setBusy(true);
    setError(null);
    const result = await crmFetch<{ job: { id: string } }>(`/api/agents/${encodeURIComponent(agent.id)}/execute`, {
      method: "POST",
      body: JSON.stringify({
        message: task.trim(), scheduledFor: date?.toISOString(), idempotencyKey: request.current.key,
      }),
    });
    submitting.current = false;
    setBusy(false);
    if (!result.ok || !result.data?.job) {
      setError(result.error || "Could not confirm the execution request. Submit again to check the same request.");
      return;
    }
    onQueued(result.data.job.id);
  };

  return <dialog ref={dialogRef} aria-labelledby="fleet-run-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
    className={cn(CONSOLE_PANEL, "m-auto w-[calc(100%-2rem)] max-w-lg text-ink backdrop:bg-black/65")}>
    <form onSubmit={submit} className="space-y-4">
      <div className="flex justify-between items-start gap-2">
        <h3 id="fleet-run-title" className={CONSOLE_SECTION_TITLE}>Run {agent.name}</h3>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Close execution form" className={CONSOLE_BTN_SECONDARY}>
          <X aria-hidden="true" className="w-4 h-4" />
        </button>
      </div>
      <label className="block space-y-1 text-xs">
        <span>Task instructions</span>
        <textarea className={cn(CONSOLE_INPUT, "w-full px-3 py-2")} rows={4} value={task} maxLength={4000}
          required disabled={busy} onChange={(event) => setTask(event.target.value)} />
      </label>
      <label className="block space-y-1 text-xs">
        <span>When to run</span>
        <select className={cn(CONSOLE_INPUT, "block w-full px-3 py-2")} value={mode} disabled={busy}
          onChange={(event) => setMode(event.target.value === "later" ? "later" : "now")}>
          <option value="now">As soon as the worker is available</option>
          <option value="later">Schedule for later</option>
        </select>
      </label>
      {mode === "later" && <label className="block space-y-1 text-xs">
        <span>Date and time in your device’s timezone</span>
        <input type="datetime-local" className={cn(CONSOLE_INPUT, "block w-full px-3 py-2 [color-scheme:dark]")}
          required value={scheduledTime} disabled={busy} onChange={(event) => setScheduledTime(event.target.value)} />
      </label>}
      {error && <p role="alert" className="text-xs text-state-error-ink">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} disabled={busy} className={CONSOLE_BTN_SECONDARY}>Close</button>
        <button type="submit" disabled={busy || !task.trim()} className={CONSOLE_BTN_PRIMARY}>
          {busy ? "Submitting…" : mode === "later" ? "Schedule execution" : "Run now"}
        </button>
      </div>
    </form>
  </dialog>;
}
