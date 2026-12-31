'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { MotionProvider } from '@/lib/motion/MotionProvider';
import { useUIStore } from '../store/uiStore';
import { useAuthStore, setupAuthListener } from '../store/authStore';
import { ConsentBanner } from './ConsentBanner';
import { Navbar } from './Navbar';
import { NimbusSpectrumFooter } from './blueprint/NimbusSpectrumFooter';
import { MobileFloatingNavigation } from './MobileFloatingNavigation';
import { Footer } from './Footer';
import { MobileAppDiscovery } from './MobileAppDiscovery';
import { AmbientEnvironment } from './AmbientEnvironment';
import { PageTransition } from './ui/PageTransition';
import { ToastViewport } from './ui/ToastViewport';
import { CursorProvider } from '../cursor';
import { OpticalGlassFilter } from './spatial/OpticalGlassFilter';
import { DemoBusinessProvider } from './flagship/DemoBusinessContext';
import { attachAdaptiveRootSync } from '@/lib/flagship/adaptiveExperience';

const CommandCenter = dynamic(
  () => import('./CommandCenter').then((m) => m.CommandCenter),
  { ssr: false }
);
const SignupModal = dynamic(
  () => import('./SignupModal').then((m) => m.SignupModal),
  { ssr: false }
);
const DemoModal = dynamic(
  () => import('./modals/DemoModal').then((m) => m.DemoModal),
  { ssr: false }
);

export function ClientShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const isOpticalStudio = pathname === '/optical-studio';
  const isInternalRoute =
    pathname.startsWith('/setup') ||
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/command');
  const isAuthRoute =
    pathname === '/login' ||
    pathname === '/signup' ||
    pathname === '/admin/login' ||
    pathname.startsWith('/auth/');
  const isStandaloneFlow =
    pathname.startsWith('/book/') ||
    pathname.startsWith('/intake/') ||
    pathname.startsWith('/pay/') ||
    pathname === '/pair' ||
    pathname.startsWith('/pair/') ||
    pathname === '/chat' ||
    pathname === '/cursor-playground' ||
    pathname === '/motion-prototype';

  const isPublicMarketing =
    !isOpticalStudio && !isInternalRoute && !isAuthRoute && !isStandaloneFlow;
  const showNavbar = isPublicMarketing;
  const showFooter = isPublicMarketing;
  const DemoScope = isPublicMarketing ? DemoBusinessProvider : React.Fragment;
  const showInternalAmbient = !isOpticalStudio && !isPublicMarketing && !isInternalRoute;
  const showInternalMobileNav =
    isInternalRoute && !isAuthRoute && !isOpticalStudio && !pathname.startsWith('/command');

  const isSignupOpen = useUIStore((state) => state.isSignupOpen);
  const closeSignup = useUIStore((state) => state.closeSignup);
  const isDemoOpen = useUIStore((state) => state.isDemoOpen);
  const closeDemo = useUIStore((state) => state.closeDemo);
  const theme = useUIStore((state) => state.theme);
  const themeMode = useUIStore((state) => state.themeMode);
  const initTheme = useUIStore((state) => state.initTheme);
  const setThemeMode = useUIStore((state) => state.setThemeMode);
  const initSession = useAuthStore((state) => state.initSession);

  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    initTheme();
    initSession();
    const cleanupAuth = setupAuthListener();
    return () => {
      cleanupAuth();
    };
  }, [initSession, initTheme]);

  useEffect(() => {
    if (isPublicMarketing || themeMode !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => setThemeMode('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [isPublicMarketing, themeMode, setThemeMode]);

  useEffect(() => {
    if (isPublicMarketing) return attachAdaptiveRootSync();
  }, [isPublicMarketing]);

  useEffect(() => {
    if (isPublicMarketing) {
      document.documentElement.classList.add('dark');
      return;
    }
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme, isPublicMarketing]);

  return (
    <MotionConfig reducedMotion="user">
      <MotionProvider>
        <CursorProvider>
          <DemoScope>
            {isPublicMarketing && <OpticalGlassFilter />}
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[9999] focus:bg-emerald-500 focus:text-black focus:px-4 focus:py-2 focus:rounded-lg focus:font-bold"
          >
            Skip to main content
          </a>
          {showInternalAmbient && <AmbientEnvironment />}
          {mounted && <CommandCenter />}
          {isPublicMarketing ? <Navbar enhanced /> : showNavbar && <Navbar />}
          <main
            id="main-content"
            aria-label="Main content"
            data-optical-capture={showNavbar ? 'box' : undefined}
            className={
              isPublicMarketing
                ? 'sx-public-shell relative z-10 flex-1 flex flex-col'
                : 'relative z-10 flex-1 flex flex-col'
            }
          >
            {pathname === '/' ? children : <PageTransition
              className="flex-1 flex flex-col"
              enhanced={isPublicMarketing}
            >
              {children}
            </PageTransition>}
          </main>
          {isPublicMarketing ? (
            <><NimbusSpectrumFooter /><MobileAppDiscovery automatic /></>
          ) : (
            showFooter && <><Footer /><MobileAppDiscovery automatic={false} /></>
          )}
          {showInternalMobileNav && <MobileFloatingNavigation />}

          {mounted && (
            <>
              <AnimatePresence>
                {isSignupOpen && <SignupModal onClose={closeSignup} />}
                {isDemoOpen && <DemoModal onClose={closeDemo} />}
              </AnimatePresence>
              <ToastViewport />
              {isPublicMarketing && <ConsentBanner />}
            </>
          )}
          </DemoScope>
        </CursorProvider>
      </MotionProvider>
    </MotionConfig>
  );
}
