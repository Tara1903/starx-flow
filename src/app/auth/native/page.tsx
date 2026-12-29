import type { Metadata } from 'next';
import { NativeAuthClient } from '@/components/auth/NativeAuthClient';

export const metadata: Metadata = {
  title: 'Authorize App — StarX Flow',
  robots: { index: false, follow: false },
};

export default async function NativeAuthPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (typeof v === 'string') qs.set(k, v);
  }
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12 text-ink">
      <NativeAuthClient queryString={qs.toString()} />
    </main>
  );
}
