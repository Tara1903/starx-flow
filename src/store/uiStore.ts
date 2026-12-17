import { create } from 'zustand';

export type Theme = 'dark' | 'light';
export type ThemeMode = 'dark' | 'light' | 'system';
export type AuthMode = 'login' | 'signup';

const THEME_STORAGE_KEY = 'starx_theme';

export function resolveEffectiveTheme(mode: ThemeMode): Theme {
  if (mode === 'light' || mode === 'dark') return mode;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

export function applyDocumentTheme(theme: Theme) {
  if (typeof document === 'undefined') return;
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}

interface UIState {
  isSignupOpen: boolean;
  authMode: AuthMode;
  isFirstVisitPrompt: boolean;
  isDemoOpen: boolean;
  isCommandCenterOpen: boolean;
  theme: Theme;
  themeMode: ThemeMode;
  openSignup: () => void;
  openLogin: () => void;
  openFirstVisitPrompt: () => void;
  setAuthMode: (mode: AuthMode) => void;
  closeSignup: () => void;
  toggleSignup: () => void;
  openDemo: () => void;
  closeDemo: () => void;
  toggleDemo: () => void;
  openCommandCenter: () => void;
  closeCommandCenter: () => void;
  toggleCommandCenter: () => void;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  setThemeMode: (mode: ThemeMode) => void;
  initTheme: () => void;
}

export const useUIStore = create<UIState>((set, get) => ({
  isSignupOpen: false,
  authMode: 'signup',
  isFirstVisitPrompt: false,
  isDemoOpen: false,
  isCommandCenterOpen: false,
  theme: 'dark',
  themeMode: 'dark',
  openSignup: () => set({ isSignupOpen: true, authMode: 'signup', isFirstVisitPrompt: false }),
  openLogin: () => set({ isSignupOpen: true, authMode: 'login', isFirstVisitPrompt: false }),
  openFirstVisitPrompt: () => set({ isSignupOpen: true, authMode: 'signup', isFirstVisitPrompt: true }),
  setAuthMode: (authMode) => set({ authMode }),
  closeSignup: () => set({ isSignupOpen: false, isFirstVisitPrompt: false }),
  toggleSignup: () => set((state) => ({ isSignupOpen: !state.isSignupOpen })),
  openDemo: () => set({ isDemoOpen: true }),
  closeDemo: () => set({ isDemoOpen: false }),
  toggleDemo: () => set((state) => ({ isDemoOpen: !state.isDemoOpen })),
  openCommandCenter: () => set({ isCommandCenterOpen: true }),
  closeCommandCenter: () => set({ isCommandCenterOpen: false }),
  toggleCommandCenter: () =>
    set((state) => ({ isCommandCenterOpen: !state.isCommandCenterOpen })),
  toggleTheme: () => {
    const next: Theme = get().theme === 'dark' ? 'light' : 'dark';
    if (typeof window !== 'undefined') {
      try { window.localStorage.setItem(THEME_STORAGE_KEY, next); } catch { /* ignore */ }
    }
    applyDocumentTheme(next);
    set({ theme: next, themeMode: next });
  },
  setTheme: (theme) => {
    if (typeof window !== 'undefined') {
      try { window.localStorage.setItem(THEME_STORAGE_KEY, theme); } catch { /* ignore */ }
    }
    applyDocumentTheme(theme);
    set({ theme, themeMode: theme });
  },
  setThemeMode: (mode) => {
    const resolved = resolveEffectiveTheme(mode);
    if (typeof window !== 'undefined') {
      try { window.localStorage.setItem(THEME_STORAGE_KEY, mode); } catch { /* ignore */ }
    }
    applyDocumentTheme(resolved);
    set({ theme: resolved, themeMode: mode });
  },
  initTheme: () => {
    if (typeof window === 'undefined') return;
    let stored: string | null = null;
    try { stored = window.localStorage.getItem(THEME_STORAGE_KEY); } catch { /* ignore */ }
    const mode: ThemeMode = stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'dark';
    const resolved = resolveEffectiveTheme(mode);
    set({ theme: resolved, themeMode: mode });
  },
}));
