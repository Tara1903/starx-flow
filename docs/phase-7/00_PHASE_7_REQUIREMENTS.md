# 00 — Phase 7 Requirements & Locked Scope

**Owner:** Tara Singh | **Date:** 25 December 2026 (IST) | **Gate:** M00 **APPROVED** (`D-701`–`D-708`, 2026-12-25) — M01–M29 authorized; STOP at M30  
**Target Acceptance:** Evidence-supported **9.7/10** (never `10/10`, never fabricated) | **Budget:** **₹0** incremental dev/distribution wherever feasible

## 1. Mission
Deliver StarX Flow's native **Kotlin Multiplatform (KMP)** ecosystem consuming the **existing authoritative Next.js + Supabase backend** (zero backend rewrite in Kotlin), wrapped in an original **StarX Liquid** optical visual system and verified per target cohort.

## 2. Device Scope (13 Categories)
- **Full Business OS (9):** Android phone, Android tablet, Android foldable, Chromebook (adaptive Android runtime), Windows (Compose Desktop/JVM), Linux (Compose Desktop/JVM), iPhone (Compose Multiplatform iOS — source-ready), iPad (Compose Multiplatform iOS — source-ready), macOS (Compose Desktop/JVM + native interop — source-ready).
- **Companion-only (2):** Wear OS (Compose for Wear OS), Apple Watch (SwiftUI watchOS — source-ready).
- **Display/Dashboard-only (2):** Android TV (Compose for TV), Apple TV (SwiftUI tvOS — source-ready).
- **Explicitly Excluded:** Vision Pro, Android XR, automotive, any new web app, Baileys/direct WhatsApp calling, unapproved SMS/Twilio expansion.

## 3. Hard Boundaries
1. **No implementation before owner approves M00.** No edits to `src/`, `mobile/`, or any other worktree during M00.
2. **No embedded WebViews as app UI** (system browser allowed only for OAuth, checkout, legal, external providers).
3. **No secrets in clients:** Zero service-role keys, admin credentials, raw AI/provider keys, OAuth client secrets, or signing keys.
4. **Compatibility & Backend Reuse:** Existing web app, `origin/main` (`0058e54`), and hosted Supabase ledger (`80`) stay untouched until separately authorized. Only minimal backwards-compatible additive native contracts may be proposed in M01.
5. **Apple Boundary:** Source-ready only (`iPhone`, `iPad`, `macOS`, `Apple Watch`, `Apple TV`); native compilation/runtime/signing/store verification explicitly **deferred** (no paid macOS cloud/membership).
6. **Launch Date Reality:** Jan 1, 2027 is a product aspiration, **not** a Phase 7 delivery commitment. Do not hold web releases or silently trim native scope to chase a date.
7. **Readiness Vocabulary:** Strictly distinguish `source-ready`, `build-verified`, `runtime-verified`, `release-ready`, and `blocked/deferred`. Never average deferred Apple runtime into verified Android/Windows scores.

## 4. Non-Negotiable Acceptance Gates
- Zero unapproved production/repo mutations, zero critical/high security/authZ/tenant defects, zero secret leaks, zero lost eligible mutations/duplicate side effects, real optical refraction prototype proof on Android & desktop before broad UI rollout, reproducible checksummed artifacts for verified cohorts, and separate owner release/merge approval.
