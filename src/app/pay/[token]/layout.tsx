import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Payment',
  robots: { index: false, follow: false, nocache: true },
};

export default function PayLayout({ children }: { children: ReactNode }) {
  return children;
}
