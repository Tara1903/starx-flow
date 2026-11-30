"use client";

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { crmFetch } from '@/lib/crm/crmApi';
import { SignupModal } from '@/components/SignupModal';

function SignupContent() {
  const searchParams = useSearchParams();
  const returnUrl = searchParams.get('returnUrl') || '/setup/welcome';
  const mode = (searchParams.get('mode') as 'login' | 'signup') || 'signup';

  const rawInvite = searchParams.get('invite');
  const invitation = searchParams.get('invited') === '1';
  const invalid = searchParams.get('invited') === 'invalid';
  const user = useAuthStore(state => state.user);
  const loading = useAuthStore(state => state.isLoading);
  const logout = useAuthStore(state => state.logout);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (rawInvite !== null) window.location.replace('/signup/invite?token=' + encodeURIComponent(rawInvite));
  }, [rawInvite]);

  const accept = async () => {
    setSubmitting(true);
    setError(null);
    const result = await crmFetch<{ success: boolean }>('/api/team/accept', { method: 'POST', body: '{}' });
    if (result.ok && result.data?.success) window.location.replace('/dashboard');
    else {
      setError(result.error || 'Could not accept your invitation.');
      setSubmitting(false);
    }
  };

  if (rawInvite !== null || (invitation && loading)) return <p role="status" className="p-8">Loading invitation…</p>;
  if (invalid || invitation && user) return (
    <section className="mx-auto mt-32 w-full max-w-lg space-y-4 rounded-2xl bg-[#101c17] p-8">
      <h1 className="text-xl font-semibold">Workspace invitation</h1>
      {invalid ? <p role="alert">This invitation link is invalid. Ask the workspace administrator for a new link.</p> : <>
        <p>Accept this invitation as {user?.email}.</p>
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={submitting} onClick={accept} className="rounded-lg bg-emerald-400 px-4 py-2 font-semibold text-black">Accept invitation</button>
          <button type="button" disabled={submitting} onClick={logout} className="rounded-lg border border-emerald-500 px-4 py-2">Use another account</button>
        </div>
      </>}
    </section>
  );

  return (
    <SignupModal
      isStandalone={true}
      defaultMode={mode}
      returnUrl={returnUrl}
      invitation={invitation}
    />
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#020a07] text-[#f0f5ef] flex items-center justify-center font-sans">
        <div className="w-10 h-10 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin" />
      </div>
    }>
      <SignupContent />
    </Suspense>
  );
}
