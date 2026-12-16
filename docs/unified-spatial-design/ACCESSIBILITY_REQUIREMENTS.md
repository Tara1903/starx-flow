# Accessibility Requirements (WCAG 2.2 AA Target)

1. Contrast >= 4.5:1 for normal text and >= 3:1 for large text/graphical controls across BOTH Dark (`#F1F5F9`/`#9CA9B8` on `#090B0F`–`#191F28`) and Light (`#111827`/`#64748B` on `#F7F8FA`/`#FFFFFF`), plus optical glass navbar (`data-nav-surface="light" | "dark"`).
2. Keyboard navigation & focus rings (`:focus-visible` preserved cleanly, logical Tab order, `Escape` closing drawers/dialogs/sheets with trigger focus restoration).
3. Screen-reader semantics: `aria-current="page"` on active nav items, accessible names for icon-only buttons, form `<label>` associations, `role="status"` / `aria-live="polite"` notifications, and status badges always pairing colour with text/icons.
4. Touch & reflow: >= `44×44 CSS px` interactive targets where practical on mobile, 200% zoom & `320px` width reflow without clipped controls, and full `prefers-reduced-motion` compliance.
