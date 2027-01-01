import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Verify Demo',
  robots: { index: false, follow: false, nocache: true },
};

export default function VerifyDemoLayout({ children }: { children: ReactNode }) {
  return children;
}
