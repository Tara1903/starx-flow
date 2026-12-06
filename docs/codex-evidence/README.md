# StarX Flow engineering evidence

## Project entry draft

**Title** — StarX Flow, an AI workspace for service businesses across web and Android

**Problem** — Service teams often handle messages, booking changes and follow-up in separate tools. When a conversation becomes work, staff have to reconstruct the customer context and may miss the handoff.

**Solution** — StarX Flow connects the inbox, customer records, appointments and follow-up work in one workspace. The web console handles configuration and deeper workflows. The Android companion supports day-to-day work, with a scoped cache and retry queue for eligible updates. Staff can take over conversations, and the AI Playground previews a response without sending to customers.

**Technical summary** — Next.js and TypeScript drive the web console and API. PostgreSQL and Supabase Auth supply data and identity, with server-side workspace authorization. The web optical engine uses WebGL surfaces, layered glass and refractive navigation. Kotlin and Compose Multiplatform power the mobile client, SQLDelight manages its scoped cache and outbox, and Firebase handles Android notifications. Signed APK distribution is gated on approval of the exact checksum, with short-lived private storage URLs.

## Verifiable development history

Git references describe implementation milestones. Author metadata alone does not identify the editing agent. Use original Codex chat or task evidence to attribute individual changes in the submitted materials.

| Reference | What it demonstrates |
| --- | --- |
| `877ed04`, `5f688be` | Optical engine, material model, studio and refraction infrastructure |
| `d927f32`, `2ce50a9`, `139446a` | Scroll choreography, optical render-loop improvements and fewer framebuffer reallocations |
| `cb546cf` | Reconciliation of production main, the approved design and the Android branch in the original project |
| `e8d3ff9`, `b3f8227` | Inbox isolation and recovery, scoped AI Playground, native icon and Android API compatibility |
| Final release-integration commit | APK approval guard, private storage delivery, showcase assets and local verification |

## Evidence boundaries

The Android emulator verified the in-place update from build 2 to build 3. Nine shared mobile tests passed, including workspace binding and outbox recovery. The release build passed lint and both artifacts verified against the existing signer. The WebGL commits document performance engineering changes. Record fps or frame timings only with the measured device, scenario and software settings. Galaxy S22 performance, authenticated production workflows and live push delivery require their own evidence. Synthetic fixture results do not establish provider delivery.

Use the [demo script](DEMO-SCRIPT.md), [release runbook](../development/CONSOLIDATED-RELEASE.md), [engineering checkpoint](../development/execution-state.json) and the sanitized evidence approved for publication. Keep signing material, reviewer credentials, private account details and Meta evidence outside the competition package.

## Organizer requirements

The official page describes an invite-only program for working software professionals with at least one year of full-time experience. Invite materials provide the session schedule and joining link. The page describes a live build and subsequent submission. Acceptance of an existing project, the exact contest deadline and upload form remain to be confirmed with the organizers or invitation materials. The project history predates this preparation, so disclose it and use only work the organizer permits. No application has been submitted. [Official Build with Codex page](https://www.geeksforgeeks.org/build-with-codex)
