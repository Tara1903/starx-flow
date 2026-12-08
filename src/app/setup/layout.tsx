"use client";

import React, { useEffect } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';

import { useOnboardingStore } from '../../store/onboardingStore';
import { useAuthStore } from '../../store/authStore';
import { SetupHeader } from '../../components/setup/SetupHeader';
import { SetupChecklist } from '../../components/setup/SetupChecklist';
import { Loader2 } from 'lucide-react';

function SetupLayoutContent({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const location = usePathname();
  const searchParams = useSearchParams();
  const reopenMode = searchParams?.get('reopen') === '1';
  const { isLoggedIn, isLoading: authLoading, user } = useAuthStore();
  const { isComplete, isFetching, fetchOnboarding, currentStep, steps } = useOnboardingStore();

  const isChannelConfigRoute =
    reopenMode ||
    location === '/setup/whatsapp' ||
    location === '/setup/instagram' ||
    location === '/setup/sms';

  const [loadedUser, setLoadedUser] = React.useState<string | null>(null);
  useEffect(() => {
    // 1. If auth is loading, wait
    if (authLoading) return;

    // 2. Enforce authentication guard
    if (!isLoggedIn) {
      router.push(`/signup?returnUrl=${encodeURIComponent(location || '/setup/welcome')}`);
      return;
    }

    // 3. Sync onboarding progress from DB if logged in
    let active = true;
    const id = user?.id;
    if (id) void fetchOnboarding().then(() => { if (active) setLoadedUser(id); });
    return () => { active = false; };
  }, [isLoggedIn, authLoading, user?.id, router, fetchOnboarding]);

  useEffect(() => {
    // 4. Once onboarding data is loaded
    if (!user || loadedUser !== user.id || isFetching || authLoading) return;
    const requested = steps.find(step => step.route === location);
    const missing = requested?.dependencies.find(id => !steps.some(s => s.id === id && (s.state === 'complete' || s.state === 'skipped')));
    if (!isComplete && !user.onboardingComplete && missing) {
      router.replace(steps.find(s => s.id === missing)?.route || '/setup/account');
      return;
    }

    // 5. If onboarding is complete, redirect general onboarding routes to dashboard,
    // while permitting direct access to channel configuration pages linked from Settings.
    if (!isChannelConfigRoute && (isComplete || (user && user.onboardingComplete))) {
      router.push('/dashboard');
      return;
    }

    // 6. If they are on the root `/setup` route, redirect to the current active step
    if (location === '/setup' || location === '/setup/') {
      const activeStep = steps.find(s => s.id === currentStep);
      if (activeStep) {
        router.push(activeStep.route);
      } else {
        router.push('/setup/account');
      }
    }
  }, [isComplete, isFetching, currentStep, location, authLoading, router, loadedUser, user, steps, isChannelConfigRoute]);

  // Loading state
  if (
    authLoading ||
    isFetching ||
    !user ||
    loadedUser !== user.id ||
    (!isChannelConfigRoute && (isComplete || user.onboardingComplete))
  ) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-canvas text-ink">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
        <p className="mt-4 text-xs font-semibold font-mono text-ink-secondary/70 tracking-wider uppercase">Loading Onboarding...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col font-sans selection:bg-emerald-500/20 selection:text-emerald-400 relative overflow-hidden">
      
      {/* Background Emerald Ambient Depth */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div
          className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[550px]"
          style={{ background: "radial-gradient(ellipse at 50% 0%, rgba(40, 223, 160, 0.12) 0%, rgba(16, 185, 129, 0.04) 50%, transparent 80%)" }}
        />
        <div
          className="absolute bottom-0 right-1/4 w-[600px] h-[600px]"
          style={{ background: "radial-gradient(circle, rgba(16,185,129,0.06) 0%, transparent 70%)" }}
        />
      </div>

      {/* Onboarding Header */}
      <SetupHeader />

      {/* Main Layout Area */}
      <div role="region" aria-label="Onboarding setup" className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 pb-32 lg:pb-12 z-10">
        <div className="flex flex-col lg:flex-row gap-8 items-start h-full">
          
          {/* Step Contents */}
          <div className="flex-1 w-full order-1 min-h-[500px] flex flex-col">
            {children}
          </div>

          {/* Checklist Sidebar */}
          <div className="w-full lg:w-auto order-2 hidden lg:block">
            <SetupChecklist />
          </div>

        </div>
      </div>

      {/* Mobile Progress & Checklist Overlay */}
      <div className="lg:hidden">
        <SetupChecklist mobile />
      </div>

    </div>
  );
}

export default function SetupLayout({ children }: { children: React.ReactNode }) {
  return (
    <React.Suspense
      fallback={
        <div className="flex h-screen w-screen flex-col items-center justify-center bg-canvas text-ink">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
          <p className="mt-4 text-xs font-semibold font-mono text-ink-secondary/70 tracking-wider uppercase">Loading Onboarding...</p>
        </div>
      }
    >
      <SetupLayoutContent>{children}</SetupLayoutContent>
    </React.Suspense>
  );
}
