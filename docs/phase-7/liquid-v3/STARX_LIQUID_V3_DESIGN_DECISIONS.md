# StarX Liquid V3 — Design Decisions Log (Owner Approval Gate)

All creative decisions remain **proposed pending explicit owner sign-off**. No native `mobile/` code has been changed.

| ID | Decision | Recommended Choice | Alternatives Rejected | Rationale |
|---|---|---|---|---|
| **D-V3-01** | Flagship Desktop Home | **Concept 1 · Spatial Intelligence Bento** (`a1-spatial-bento`) | `Command Workspace` (hides Workforce/Inbox), `Living Canvas` (higher daily triage friction) | Balances calm executive overview, reconciled KPI, Health gauge, Workforce, Schedule & Decisions |
| **D-V3-02** | Standalone Packaging | **100% self-contained `docs/phase-7/liquid-v3/`** | Repo-relative fonts/assets (breaks when ZIP extracted) | Verified offline with zero CDN/repo refs |
| **D-V3-03** | Optical Glass Pipeline | **Dual-texture SDF + Snell `IOR 1.50` + smooth Gaussian buffer** | Single-pass 13-tap Poisson blur (causes ghosted duplicate text) | Fair blur baseline & silky V3 Frost; byte-matched `.glsl` enforced automatically |
| **D-V3-04** | Glass Placement | **Selective functional layer only** | Glass-on-glass cards (kills readability & GPU battery) | Matte content surfaces maximize data clarity |
| **D-V3-05** | Navigation Signature | **Split Crystal Horizon Dock** (Bottom/Left/Right configurable) | Classic persistent left sidebar / copied macOS dock | Unmistakable StarX brand identity flanking the live Intelligence bridge |
| **D-V3-06** | Desktop Window Chrome | **Immersive top-edge reveal pill (`Alt+Shift+T`, `Esc` exits)** | Permanent title bar | Maximizes calm canvas while preserving Win11 Snap Zones |
| **D-V3-07** | Billing Provider | **Creem sole Merchant of Record** | Restoring retired Polar references | Aligns strictly with current production contract |
| **D-V3-08** | Auth & Pairing Codes | **Human-language 8-char alphanumeric (`XXXX-XXXX`)** | Protocol jargon (`PKCE`, `31^8`, `WebView`) | Clear customer UX without security theatre |
| **D-V3-09** | Personal Accent Safety | **Locked semantic `OK/Warn/Err/Info` + blocked in HC** | Letting personal accents override error/status colors | Prevents dangerous color confusion & HC regression |
| **D-V3-10** | TV & Watch Safety | **TV monitoring-only · Watch `Hold to review`** | Direct payment/delete execution on TV or wrist | Prevents accidental irreversible actions |
| **D-V3-11** | Tier C Honesty | **Explicit `"Not enabled"` labels** | Implying fake live voice/memory/attach/ML | Maintains strict trust at design & product gates |
| **D-V3-12** | Apple Validation Scope | **`Source-ready only — no macOS host`** | Claiming iOS/macOS/tvOS/watchOS verified | Honest hardware boundary pending macOS runner |
