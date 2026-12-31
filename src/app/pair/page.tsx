import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { PairClient } from './PairClient';

export const metadata: Metadata = {
  title: 'Pair Device | StarX Flow',
  description: 'Securely approve an Android TV or companion Watch sign-in code.',
  robots: { index: false, follow: false, nocache: true },
};

export default function PairPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#070b0a] text-white flex items-center justify-center p-6">
          <div className="w-8 h-8 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin" />
        </div>
      }
    >
      <PairClient />
    </Suspense>
  );
}
