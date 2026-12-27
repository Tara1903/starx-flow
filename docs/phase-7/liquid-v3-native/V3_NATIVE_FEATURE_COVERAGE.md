# StarX Liquid V3 — Native Feature Coverage & Backend Boundary Manifest

All existing `:shared` backend integrations, Room persistence, offline outbox, PKCE / 8-char OTP auth, multi-tenant isolation, and Creem billing remain **100% preserved and untouched** during the V3 Visual Pilot.

| Module / Capability | Existing Backend / Local Contract | Pilot Status | Guardrails Preserved |
|---|---|---|---|
| **Auth & Onboarding** | 8-char unambiguous OTP + system-browser PKCE | Copy refined (human-language) | Zero embedded WebViews; zero protocol jargon in user copy |
| **Spatial Intelligence Bento Home** | `DashboardSummary`, `conversations`, `appointments`, `agents`, `autopilotApprovals` | **Pilot-upgraded** | Exact reconciled `€48,920`; dynamic workforce counts; honest `Predictive Forecast · Not enabled` |
| **Unified Inbox** | Thread list, draft saving, send reply, AI/human control mode | Shell/token-inherited | Zero auto-send; offline disables send |
| **CRM Pipeline & Table** | `Lead` create/update, stage filtering | Shell/token-inherited | Accessible Table view preserved |
| **Calendar** | `Appointment` timezone-aware list | Fixture dates reconciled (`Dec 24–28`) | Holiday `Fri 25` excluded from sample bookings |
| **Orders & Billing** | `Order`, `BillingInvoiceDto`, Creem checkout/portal | Preserved | **Creem sole Merchant of Record** (`Polar: 0`) |
| **Tasks** | `TaskItem` create/toggle | Shell/token-inherited | Real status callbacks intact |
| **AI Workforce** | `Agent` active/paused/approval gating | Dynamic status counts | No invented private thoughts |
| **Autopilot** | Objectives + risk-tiered approvals | Home Decision Centre `Approve/Inspect` & `Review/Reject` | Offline disables approval mutation; L2 Supervised default |
| **SXIE / Knowledge / Automation / Connect / Analytics / Notifications** | Existing DTOs & API clients | Shell/token-inherited (full V3 rollout Stage 2) | Workspace-bound authorization intact |
| **Settings & Personalization** | DataStore prefs + Device sessions + Pairing | New `AMBER` preset + `PRISM` default | Revoke device remains destructive crimson AA |
| **5-Way Optical Design Lab** | Non-prod dev flag (`allowDesignLab = env != PROD`) | **Pilot-upgraded** | Strictly disabled in `PROD` builds |

## Tier C Honest `"Not enabled"` Features (Never Faked)
- Real-time voice backend (`Not enabled`)
- File/image attachment uploads in AI Studio (`Not enabled`)
- AI memory editing (`Not enabled`)
- Predictive ML revenue forecasting (`Not enabled`)
- Cloud-synced Home Bento layout customization (`local session` only)
