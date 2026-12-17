import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { V2Stage } from '@/components/prototype/V2Stage';
import './motion-v2.css';

export const metadata: Metadata = {
  title: 'StarX Flow — Motion V2 Study',
  robots: { index: false, follow: false, noarchive: true },
};

export default function MotionPrototypePage() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return <V2Stage />;
}
