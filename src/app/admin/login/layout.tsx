import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Admin Sign in',
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminLoginLayout({ children }: { children: ReactNode }) {
  return children;
}
