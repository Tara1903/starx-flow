"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useAuthStore } from "../../../store/authStore";
import { crmFetch, type WorkspaceSelection } from "@/lib/crm/crmApi";
import { SalesOpsSection } from "../../../screens/dashboard/SalesOpsSection";

/**
 * Dedicated authenticated Sales Operations interface (`/dashboard/sales`).
 * Enforces standard StarX Flow authentication and explicit workspace selection
 * without weakening session verification or bypassing capability restrictions.
 */
export default function SalesOperationsPage() {
  const router = useRouter();
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const isLoading = useAuthStore((s) => s.isLoading);
  const user = useAuthStore((s) => s.user);
  const [scope, setScope] = useState<WorkspaceSelection | null>(null);
  const [error, setError] = useState("");
  const userId = user?.id;
  const activeScope = scope?.userId === userId ? scope : null;

  useEffect(() => {
    if (isLoading) return;
    if (!isLoggedIn) {
      router.replace("/login?returnUrl=/dashboard/sales");
    }
  }, [isLoading, isLoggedIn, router]);

  useEffect(() => {
    if (isLoading || !isLoggedIn || !userId) return;
    let current = true;
    void crmFetch<WorkspaceSelection>("/api/team/workspaces", { cache: "no-store" }).then((result) => {
      if (!current) return;
      if (result.ok && result.data?.userId === userId) setScope(result.data);
      else setError("Could not verify active workspace.");
    });
    return () => {
      current = false;
    };
  }, [isLoading, isLoggedIn, userId]);

  const switchWorkspace = async (organizationId: string) => {
    const result = await crmFetch("/api/team/workspaces", {
      method: "POST",
      body: JSON.stringify({ organizationId }),
    });
    if (result.ok) window.location.reload();
    else setError(result.error || "Could not select workspace.");
  };

  if (isLoading || !isLoggedIn || !activeScope) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center font-sans">
        <div className="w-8 h-8 rounded-full border-2 border-divider/20 border-t-action-hover animate-spin mb-3" />
        <p className="text-xs font-medium text-ink-secondary">Verifying Sales Operations workspace...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-divider/20 bg-surface/80 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg border border-divider/30 px-2.5 py-1.5 text-xs hover:bg-white/5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Dashboard
          </Link>
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
            StarX Flow · Dedicated Sales Operations
          </span>
        </div>

        {(activeScope.selectionRequired || activeScope.workspaces.length > 1) && (
          <label className="flex items-center gap-2 text-xs">
            <span>Workspace</span>
            <select
              aria-label="Workspace"
              value={activeScope.organizationId ?? ""}
              onChange={(e) => void switchWorkspace(e.target.value)}
              className="rounded border border-emerald-800 bg-surface px-2 py-1"
            >
              {activeScope.selectionRequired && <option value="" disabled>Choose a workspace</option>}
              {activeScope.workspaces.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </label>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {error && (
          <p role="alert" className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </p>
        )}
        <SalesOpsSection />
      </main>
    </div>
  );
}
