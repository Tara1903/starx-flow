"use client";

import React, { useState, useEffect } from "react";
import { ContextualQuotaBanner } from "../../components/commercial/ContextualQuotaBanner";
import { useEntitlements } from "../../components/commercial/useEntitlements";
import { Plus, Mail, Trash2, X, Loader2, Copy, Check } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuthStore } from "../../store/authStore";
import { crmFetch } from "../../lib/crm/crmApi";
import {
  CONSOLE_PANEL,
  CONSOLE_INPUT,
  CONSOLE_BTN_PRIMARY,
  CONSOLE_BTN_SECONDARY,
  CONSOLE_HEADING,
  CONSOLE_BADGE_LIVE,
  CONSOLE_BADGE_INFO,
  CONSOLE_BADGE_MUTED,
  CONSOLE_BADGE_WARN,
  CONSOLE_BADGE_DANGER,
} from "../../lib/consoleSurface";
import { cn } from "../../lib/utils";

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: "owner" | "admin" | "member";
  status: "active" | "invited";
  inviteUrl?: string;
  created_at: string;
}

export function TeamSection() {
  const user = useAuthStore((s) => s.user);
  const { snapshot: entSnapshot } = useEntitlements();
  const isReadOnly = Boolean(entSnapshot?.entitlements?.isReadOnly);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState<"admin" | "member">("member");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [teamFeedback, setTeamFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    loadMembers();
  }, [user]);

  const loadMembers = async () => {
    if (!user) return;
    try {
      const apiRes = await crmFetch<{ success: boolean; members: any[] }>("/api/team");
      if (apiRes.ok && Array.isArray(apiRes.data?.members) && apiRes.data.members.length > 0) {
        setMembers(
          apiRes.data.members.map((m) => ({
            id: m.id,
            name: m.name || "Workspace Member",
            email: m.email || "",
            role: m.role || "member",
            status: m.status === "invited" ? "invited" : "active",
            inviteUrl: m.inviteUrl,
            created_at: m.createdAt || new Date().toISOString(),
          }))
        );
        return;
      }

      const { data } = await supabase
        .from("organization_members")
        .select("id, role, created_at, user_id");

      if (data && data.length > 0) {
        setMembers(
          data.map((m: any) => ({
            id: m.id,
            name: m.user_id === user.id ? user.name : "Workspace Operator",
            email: m.user_id === user.id ? user.email : "Operator seat",
            role: m.role || "member",
            status: "active",
            created_at: m.created_at,
          }))
        );
      } else {
        setMembers([
          {
            id: "owner-1",
            name: user.name || "Business Owner",
            email: user.email || "",
            role: "owner",
            status: "active",
            created_at: new Date().toISOString(),
          },
        ]);
      }
    } catch (err) {
      console.warn("[TeamSection] Error loading team members:", err);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setTeamFeedback(null);
    const res = await crmFetch<{ success: boolean; member?: any; emailDispatched?: boolean }>("/api/team", {
      method: "POST",
      body: JSON.stringify({
        email: inviteEmail.trim(),
        fullName: inviteName.trim() || undefined,
        role: inviteRole,
      }),
    });

    if (res.ok && res.data?.member) {
      const srv = res.data.member;
      setMembers((prev) => [
        ...prev,
        {
          id: srv.id,
          name: srv.name || inviteName.trim() || inviteEmail.split("@")[0],
          email: srv.email,
          role: srv.role,
          status: "invited",
          inviteUrl: srv.inviteUrl,
          created_at: srv.createdAt || new Date().toISOString(),
        },
      ]);
      setTeamFeedback({
        type: "ok",
        text: res.data.emailDispatched
          ? `Invitation email dispatched to ${srv.email}.`
          : `Invitation link generated for ${srv.email}.`,
      });
      setIsInviteModalOpen(false);
      setInviteEmail("");
      setInviteName("");
    } else if (!res.ok && res.status !== 0 && res.status < 500) {
      setTeamFeedback({ type: "err", text: res.error || "Unable to invite member." });
    } else {
      setTeamFeedback({
        type: "err",
        text: res.error || "Unable to send invitation right now. Please try again.",
      });
    }

    setIsSubmitting(false);
  };

  const handleRemoveMember = async (member: TeamMember) => {
    if (!confirm("Revoke workspace access for this team member?")) return;
    const kind = member.status === "invited" ? "invite" : "member";
    const res = await crmFetch(`/api/team?id=${encodeURIComponent(member.id)}&kind=${kind}`, {
      method: "DELETE",
    });
    if (res.ok || res.status === 0 || res.status >= 500) {
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      setTeamFeedback({ type: "ok", text: `Removed ${member.email} from workspace.` });
    } else {
      setTeamFeedback({ type: "err", text: res.error || "Unable to remove member." });
    }
  };

  const handleCopyInvite = async (member: TeamMember) => {
    if (!member.inviteUrl) return;
    await navigator.clipboard.writeText(member.inviteUrl).catch(() => {});
    setCopiedId(member.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="h-full flex flex-col max-w-7xl mx-auto space-y-6 select-none">
      <ContextualQuotaBanner resource="team_members" label="Team Seats" />
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className={CONSOLE_HEADING}>Team management</h1>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            Manage operator seats, role permissions, and organization access
          </p>
        </div>
        <button
          type="button"
          disabled={isReadOnly}
          onClick={() => setIsInviteModalOpen(true)}
          className={cn(CONSOLE_BTN_PRIMARY, "disabled:opacity-50 disabled:cursor-not-allowed")}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Invite Member</span>
        </button>
      </div>

      {teamFeedback && (
        <div className={cn(teamFeedback.type === "err" ? CONSOLE_BADGE_DANGER : CONSOLE_BADGE_LIVE, "w-full justify-between px-4 py-2.5 rounded-xl")}>
          <span>{teamFeedback.text}</span>
          <button type="button" onClick={() => setTeamFeedback(null)} className="underline text-[11px] cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {members.map((m) => (
          <div key={m.id} className={cn(CONSOLE_PANEL, "relative flex flex-col justify-between")}>
            <div>
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-raised border border-divider flex items-center justify-center text-ink font-medium text-sm flex-shrink-0">
                    {m.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-medium text-ink truncate">{m.name}</h2>
                    <div className="flex items-center gap-1.5 text-xs text-ink-muted mt-0.5 truncate">
                      <Mail className="w-3 h-3 flex-shrink-0" strokeWidth={1.65} />
                      <span className="truncate">{m.email}</span>
                    </div>
                  </div>
                </div>

                <span
                  className={cn(
                    m.role === "owner"
                      ? CONSOLE_BADGE_LIVE
                      : m.role === "admin"
                        ? CONSOLE_BADGE_INFO
                        : CONSOLE_BADGE_MUTED,
                    "capitalize"
                  )}
                >
                  {m.role}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-divider flex items-center justify-between text-xs gap-2">
              {m.status === "active" ? (
                <span className="text-selected flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-selected" />
                  Active
                </span>
              ) : (
                <span className={CONSOLE_BADGE_WARN}>Invitation pending</span>
              )}

              <div className="flex items-center gap-1">
                {m.inviteUrl && (
                  <button
                    type="button"
                    onClick={() => handleCopyInvite(m)}
                    className="p-1.5 rounded-md text-ink-secondary hover:text-ink hover:bg-raised transition-colors cursor-pointer"
                    title="Copy invite link"
                    aria-label="Copy invite link"
                  >
                    {copiedId === m.id ? <Check className="w-3.5 h-3.5 text-action-hover" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                )}
                {m.role !== "owner" && (
                  <button
                    type="button"
                    onClick={() => handleRemoveMember(m)}
                    className="p-1.5 rounded-md text-ink-muted hover:text-state-error-ink hover:bg-state-error/10 transition-colors cursor-pointer"
                    title="Remove member"
                    aria-label="Remove member"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}

        <button
          type="button"
          onClick={() => setIsInviteModalOpen(true)}
          className="rounded-2xl border border-dashed border-divider/14 bg-canvas-alt p-6 flex flex-col items-center justify-center gap-2.5 hover:border-action-hover/35 hover:bg-surface transition-colors cursor-pointer min-h-[144px]"
        >
          <div className="w-9 h-9 rounded-lg bg-raised border border-divider flex items-center justify-center text-ink-secondary">
            <Plus className="w-4 h-4" />
          </div>
          <span className="text-xs font-medium text-ink-secondary">Invite team member</span>
        </button>
      </div>

      {isInviteModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="rounded-2xl bg-canvas-alt border border-divider/12 max-w-md w-full p-6 shadow-[0_24px_64px_rgba(0,0,0,0.75)] space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-divider">
              <h3 className="text-ink font-semibold text-sm">Invite team member</h3>
              <button
                type="button"
                onClick={() => setIsInviteModalOpen(false)}
                aria-label="Close modal"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="space-y-3.5">
              <div>
                <label className="block text-ink-secondary mb-1">Full name</label>
                <input
                  type="text"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="e.g. Elena Weber"
                  className={cn(CONSOLE_INPUT, "w-full px-3.5 py-2 text-xs")}
                />
              </div>

              <div>
                <label className="block text-ink-secondary mb-1">Email address *</label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="elena@company.com"
                  className={cn(CONSOLE_INPUT, "w-full px-3.5 py-2 text-xs")}
                />
              </div>

              <div>
                <label className="block text-ink-secondary mb-1">Role</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as any)}
                  className={cn(CONSOLE_INPUT, "w-full px-3 py-2 text-xs cursor-pointer")}
                >
                  <option value="member">Member (Conversations and bookings)</option>
                  <option value="admin">Admin (Workflows, agents, and invites)</option>
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsInviteModalOpen(false)}
                  className={CONSOLE_BTN_SECONDARY}
                >
                  Cancel
                </button>
                <button type="submit" disabled={isSubmitting} className={CONSOLE_BTN_PRIMARY}>
                  {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Send invite"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
