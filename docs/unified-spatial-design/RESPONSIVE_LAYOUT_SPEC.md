# Responsive Layout & Motion Specifications

## Responsive Matrix (`RESPONSIVE_LAYOUT_SPEC`)
- Desktop: `2560×1080`, `1920×1080`, `1536×864`, `1440×900`, `1440×750`, `1366×768`, `1280×720`, `1280×650`
- Tablet: `1024×768` (collapsed icon rail / compact nav fit), `768×1024` (compact top header + mobile dock on public, drawer on dashboard)
- Mobile: `320×700`, `360×800`, `390×844`, `412×915`, `844×390` (landscape)
- CSS-first Fluid Grid/Flexbox + container queries + dynamic viewport units (`dvh`, `svh`) + `safe-area-inset-*`. Zero horizontal document overflow (`scrollWidth <= clientWidth`).

## Motion & Interaction (`MOTION_AND_INTERACTION_SPEC`)
- **Public Nav:** Hover `120–180ms`, active state `150–220ms`, surface luminance transition `200–350ms`, mobile sheet `240–360ms`.
- **Authenticated Workspace:** Fast operational responsiveness (`100–160ms` hover/feedback, `120–200ms` tabs/controls, `180–240ms` sidebar collapse, `180–280ms` dialogs/drawers). Disable ambient 3D card tilt on workspace `GlassCard` by default (`hoverTilt={false}`) to prevent jitter on dense forms/tables. Respect `prefers-reduced-motion`.
