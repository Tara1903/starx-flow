# Performance Budget

1. **Authenticated Workspace:** Zero public WebGL scripts loaded; crisp CSS/canvas transitions; no unrequested polling or full-page rerenders on routine state switches; clean solid surfaces avoiding expensive glass refraction per row/card.
2. **Public Navigation:** Single shared WebGL2 `OpticalScene` context for navbar with bounded DPR (`<=1.5`), idle suspend (`animate: false` except during active interaction/scroll invalidation), and no per-frame DOM full-body recaptures.
3. **Public Homepage:** Preserve warm/steady `~55–60 FPS` and monitor cold-pass Energy Fibres pacing (`verify-fibre-performance.mjs`) on Intel Iris Xe without introducing regressions.
