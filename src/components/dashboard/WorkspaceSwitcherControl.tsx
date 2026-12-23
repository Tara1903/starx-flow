'use client';

import React, { useState } from 'react';
import { Building2, Plus, Check, X } from 'lucide-react';
import { useOptionalWorkspaceContext } from '@/components/workspace/WorkspaceContextProvider';
import { CONSOLE_INPUT } from '@/lib/consoleSurface';
import { cn } from '@/lib/utils';

export function WorkspaceSwitcherControl({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const ctx = useOptionalWorkspaceContext();
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [localError, setLocalError] = useState('');

  if (!ctx || !ctx.scope) return null;
  const { scope, switching, creating, switchWorkspace, createWorkspace } = ctx;
  const busy = switching || creating;

  const shouldRender =
    scope.selectionRequired || scope.workspaces.length > 1 || scope.canCreateWorkspace;
  if (!shouldRender) return null;

  const handleSwitch = async (organizationId: string) => {
    setLocalError('');
    const res = await switchWorkspace(organizationId);
    if (!res.ok && res.error) setLocalError(res.error);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    const res = await createWorkspace(newName);
    if (res.ok) {
      setNewName('');
      setShowCreate(false);
    } else if (res.error) {
      setLocalError(res.error);
    }
  };

  return (
    <div className={cn('flex flex-col items-end gap-1 min-w-0', className)}>
      <div className="flex items-center gap-1.5 min-w-0">
        {(scope.selectionRequired || scope.workspaces.length > 0) && (
          <label className="inline-flex items-center gap-1.5 min-w-0">
            <Building2 className="w-3.5 h-3.5 text-ink-muted shrink-0" aria-hidden="true" />
            <span className="sr-only">Active workspace</span>
            <select
              aria-label="Workspace"
              data-testid="workspace-switcher-select"
              disabled={busy}
              value={scope.organizationId ?? ''}
              onChange={(e) => {
                void handleSwitch(e.target.value);
              }}
              className={cn(
                CONSOLE_INPUT,
                'h-8 px-2 py-0 text-xs bg-surface border-divider text-ink max-w-[180px] truncate cursor-pointer disabled:opacity-50',
                compact && 'max-w-[140px]'
              )}
            >
              {scope.selectionRequired && (
                <option value="" disabled>
                  Choose a workspace
                </option>
              )}
              {scope.workspaces.map((item) => (
                <option key={item.id} value={item.id} className="bg-canvas-alt text-ink">
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {scope.canCreateWorkspace && !showCreate && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setLocalError('');
              setShowCreate(true);
            }}
            aria-label="Create new workspace"
            title="New workspace"
            className="inline-flex items-center gap-1 h-8 px-2 rounded-lg border border-divider bg-surface hover:bg-raised text-[11px] font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            {!compact && <span className="hidden xl:inline">New</span>}
          </button>
        )}

        {scope.canCreateWorkspace && showCreate && (
          <form onSubmit={handleCreate} className="inline-flex items-center gap-1 shrink-0">
            <input
              type="text"
              value={newName}
              disabled={busy}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Workspace name"
              minLength={2}
              maxLength={120}
              autoFocus
              className={cn(CONSOLE_INPUT, 'h-8 px-2 py-0 text-xs w-36 disabled:opacity-50')}
            />
            <button
              type="submit"
              disabled={busy || newName.trim().length < 2}
              aria-label="Confirm new workspace"
              className="h-8 w-8 rounded-lg bg-action text-on-action inline-flex items-center justify-center disabled:opacity-50 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setShowCreate(false);
                setNewName('');
                setLocalError('');
              }}
              aria-label="Cancel new workspace"
              className="h-8 w-8 rounded-lg border border-divider bg-surface text-ink-muted hover:text-ink inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        )}
      </div>

      {localError && (
        <span role="alert" className="text-[11px] text-state-error-ink max-w-[220px] truncate">
          {localError}
        </span>
      )}
    </div>
  );
}
