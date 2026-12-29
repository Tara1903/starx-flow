import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { DashboardShell } from '@/components/dashboard/DashboardShell';

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-dashboard-sans',
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-dashboard-mono',
  weight: ['400', '500', '600'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    template: '%s | StarX Flow',
    default: 'Business OS Workspace',
  },
  robots: { index: false, follow: false },
};

export default function DashboardRouteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      data-surface="dashboard"
      className={`${geist.variable} ${geistMono.variable} min-h-screen bg-canvas text-ink font-sans`}
    >
      <DashboardShell>{children}</DashboardShell>
    </div>
  );
}
