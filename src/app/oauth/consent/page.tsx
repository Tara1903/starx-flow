import type { Metadata } from 'next';
import { OAuthConsentClient } from '@/components/connect/OAuthConsentClient';

export const metadata: Metadata = {
  title: 'Authorize External Application — StarX Connect',
  robots: { index: false, follow: false },
};

export default async function OAuthConsentPage({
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
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-black">
      <OAuthConsentClient queryString={qs.toString()} />
    </main>
  );
}
