'use client';

import React from 'react';
import { DashboardLayout } from '../../screens/dashboard/DashboardLayout';
import { useWorkspaceContext } from '@/components/workspace/WorkspaceContextProvider';

/**
 * Primary authenticated Customer Workspace page (`/dashboard`).
 * Auth, workspace context, sidebar, topbar, modals, and assistant are
 * provided once by `src/app/dashboard/layout.tsx` -> `DashboardShell`.
 */
export default function Dashboard() {
  const { canManageBilling } = useWorkspaceContext();
  return <DashboardLayout canManageBilling={canManageBilling} />;
}
