# Accessibility & Responsive Plan (WCAG 2.2 AA Target — M23)

## 1. Existing Strengths to Preserve
- `<MotionConfig reducedMotion="user">` + `AccessibilityMotionEngine` + global `prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast: more`, and `forced-colors: active` media queries.
- Layered global `:focus-visible` ring + skip link (`ClientShell.tsx:119-124`).
- `GlassModal` (portal, focus trap, focus restoration, Escape close, `90dvh`, `safe-area-inset-bottom`).
- `OTPInput`, `ToastViewport`, `ResponsiveDataTable`, `GlassSwitch`/`GlassToggle`, `AnimatedTabs`, `ConsoleSidebar` arrow-key navigation.

## 2. Specific Gaps Identified in M00 (Fix in M03/M04/M23)
1. **`GlassSheet.tsx`:** Add portal rendering, `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, keyboard focus trap, previous-focus restoration on close, and Escape handler.
2. **`GlassTooltip.tsx`:** Add `aria-describedby` linking tooltip ID to trigger element + Escape dismissal (WCAG 1.4.13).
3. **`GlassButton.tsx:67`:** Replace hardcoded `focus-visible:ring-offset-black` with semantic `focus-visible:ring-offset-canvas` so light mode focus rings stay crisp.
4. **Light-Mode Contrast Audit:** Eliminate hardcoded `text-white`, `text-zinc-400`, `bg-white/[0.04]`, `bg-[#060f0c]/94`, `bg-[#09120f]/95` in `GlassChip`, `GlassToggle`, `GlassSwitch`, `GlassSegmentedControl`, `GlassSlider`, `GlassTooltip`, `AnimatedTabs`, `OTPInput`, `ToastViewport`, and `MobileFloatingNavigation`. Target `>= 4.5:1` body text, `>= 3:1` large text & UI controls in **both** light and dark modes.
5. **Status Semantics:** Ensure every AI state (Proposal, Pending Approval, Running, Completed, Failed), channel state (7-axis), and quota warning pairs color with **icon + text label** (never color alone).
6. **Touch Targets & Safe Areas:** Enforce `>= 44×44px` interactive controls on mobile (`<= 768px`), honoring `env(safe-area-inset-bottom)` across bottom nav, drawers, and `ToastViewport`.
7. **Command Palette (`CommandCenter.tsx`):** Verify `role="dialog"`, `aria-modal`, `role="combobox"`/`listbox`/`option`, `aria-activedescendant`, arrow navigation, Enter select, Escape close, focus restore.
8. **Dynamic Viewport / Height Awareness:** Verify zero horizontal overflow and comfortable fit at:
   - Desktop: `1440×900`, `1280×720`
   - Tablet: `1024×768`, `768×1024`
   - Mobile: `390×844`, `360×740`

## 3. Evidence Requirement
M23 acceptance requires **authenticated interactive screenshots** (light + dark, desktop + mobile) of real operational workflows — NOT unauthenticated login screens or loading skeletons!
