# 09 — Test, Benchmark & Acceptance Plan

## 1. Reference Workloads & Hardware
- **Available now:** Windows 11 host (`i7-1355U`, Iris Xe, `15.69 GB` RAM), Android SDK `35`/`36` + AVD `Pixel_10_Pro_XL`.
- **Owner candidates (not currently attached):** Samsung S22 (physical Android phone), TCL Android TV (physical TV).
- **Missing locally:** Tablet/foldable/Wear/TV AVDs, ChromeOS hardware, Linux GUI VM/desktop, macOS/Xcode/iOS/iPadOS/watchOS/tvOS hardware.
- **Host RAM constraint:** Run **one** heavy job at a time (never concurrent Gradle + Emulator + Next build while free RAM is `< 4 GB`).

## 2. Proposed Measurable Targets (Confirm in M00 / Validate in M26)
| Metric | Target | Notes |
|---|---|---|
| Frame rate / budget | `60 fps` (`16.67ms`), `120 fps` (`8.33ms`) where supported | Real hardware only (`S22`, Windows desktop) |
| Jank | `< 1%` in representative sustained flows | Report p50/p95/p99 + thermal/battery |
| Local input feedback | `<= 50ms` | Local UI response, not network RTT |
| Warm / cold launch | `< 1s` / `< 2s` | Named reference hardware, release build |
| Memory / leaks | Zero sustained growth over repeated nav/resize cycles | Macrobenchmark / JVM profiler |
| Offline / tenant correctness | `0` lost eligible drafts/mutations, `0` cross-tenant leaks | Real deny-path tests |

## 3. Weighted Scoring Formula (Verified Release Cohort Only)
| Dimension | Weight |
|---|---:|
| Existing feature coverage & backend contract correctness | `20%` |
| Auth, security, privacy & tenant isolation | `20%` |
| Offline, realtime & reliability | `15%` |
| Visual design, true volumetric glass & interaction | `15%` |
| Performance, battery & resource efficiency | `10%` |
| Adaptive UX & accessibility | `8%` |
| Platform-specific verification & packaging | `7%` |
| Maintainability, CI, docs & recovery evidence | `5%` |
| **Total** | **`100%`** |

- **Design diagnostic sub-score (not additive):** Identity `15%`, Glass fidelity `20%`, Motion `15%`, Responsiveness `10%`, Interaction `10%`, Rendering perf `15%`, Accessibility `10%`, Consistency `5%`.
- **Target:** `>= 9.7/10` for the **verified release cohort** (Android/Windows; Linux conditional; ChromeOS pending real hardware). **Apple source-readiness** scored **separately** — never averaged into runtime scores or marked build-verified! Never claim `10/10`.
