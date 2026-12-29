'use client';

import React from 'react';
import { SalesOpsSection } from '../../../screens/dashboard/SalesOpsSection';
import { useWorkspaceContext } from '@/components/workspace/WorkspaceContextProvider';

/**
 * Dedicated authenticated Sales Operations interface (`/dashboard/sales`).
 * Restricted header, auth check, and zero-reload workspace selection are
 * provided by `DashboardShell`.
 */
export default function SalesOperationsPage() {
  const { error } = useWorkspaceContext();

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="rounded-xl border border-state-error/40 bg-state-error/10 p-3 text-xs text-state-error-ink">
          {error}
        </p>
      )}
      <SalesOpsSection />
    </div>
  );
}
