# StarX Agentic Workforce V1 — Release & Recovery Runbook (M22 Preflight Ready)

**Status:** Milestones 01–21 Complete (Local RC Verified). **STOPPED awaiting separate explicit founder authorization before ANY hosted mutation, merge, or deployment.**

---

## 1. Exact 4 Additive Migrations & Verified SHA-256 Hashes

| Order | Migration Filename | SHA-256 Hash | Replay Status |
|---:|---|---|---|
| 1 | `20261222010000_workforce_v1_core_registry.sql` | `CA5ADDA9F456BF1C13F8256FB263B8C1E254BDE49B84B4802C6CEB8BA456F691` | `114/114` PGlite PASS (`convert_to` UTF-8 fix included) |
| 2 | `20261222020000_workforce_v1_connections_and_mcp.sql` | `85973C1457C218968EEE1DD87D8F604A4AB524CC8D062B3D6BE97D3CD3BED309` | `114/114` PGlite PASS (`enc:v2:` CHECK + col grant) |
| 3 | `20261222030000_workforce_v1_teams_tasks_eval.sql` | `89D94E4CF649F5DAB51A23AAEFF9AC9206F7E568BD3F28664EE6B78A1E3B62CE` | `114/114` PGlite PASS (`gen_random_uuid()` fix; **awaiting replacement-hash approval per Sec. 12!**) |
| 4 | `20261222040000_workforce_v1_budgets_and_caps.sql` | `E4BB76515B6177D640E553C516AEFA37A9FFC161944B5F5B15BA9DB14E8AC047` | `114/114` PGlite PASS (atomic budget RPC) |

*(Hosted baseline verified read-only: `ledger_count = 70`, `max_ver = 20261221040000`. Target post-M23 ledger: **`74`**. **NEVER run blanket `supabase db push`**!)*

---

## 2. Exact 12-Step M22 Hosted Level 5 Synthetic Org Preflight Procedure (`F-12` / Sec. 39)

**Prerequisite:** Separate explicit founder authorization in chat before touching `iotuxpcqewdzvqzncpad`. **Reuse** one of the existing immutable-audit-pinned empty suspended `SYN` org shells (`f51a70d3-b88d-43e5-a816-ca96e7f2fdb1` or `f99fe16d-3af1-4c13-bea6-555670c84db1`) so zero additional audit-pinned org clutter is created!

1. **Snapshot baseline counts (read-only):** Record `active_orgs`, `profiles`, `subs`, `leads`, `orders`, `appointments`, `autopilot_scheduler_state`, `autopilot_budget_limits`.
2. **Reactivate synthetic shell briefly:** Set chosen `SYN` org to `status = 'active'`, `plan = 'growth'` (zero real payment/Creem record).
3. **Opt into Level 5 explicitly:** Upsert `autopilot_policies` for the `SYN` org with `max_autonomy_level = 5`, `emergency_paused = false`, conservative daily/monthly investigation cap (`daily = 3`, `monthly = 5`).
4. **Seed 1 synthetic deterministic trigger:** Insert 1 stale synthetic lead (`updated_at = now() - interval '14 days'`) scoped strictly to the `SYN` org.
5. **Trigger genuine hybrid Ed25519 + ML-DSA-65 cron:** Dispatch `Process Scheduled Jobs` GitHub Actions workflow against production (zero chat request!).
6. **Verify proactive execution:** Confirm `autopilot_scheduler_state.workspaces_scanned >= 1`, `consecutive_failures = 0`, 1 detection created, 1 execution admitted via `admit_autopilot_investigation`, and `billable_to_customer = false`.
7. **Verify conservative pre-inference token reservation:** Confirm `autopilot_investigation_counters` / provider token reservation incremented *before* inference and reconciled exact delta afterward (no unbudgeted fallback).
8. **Verify org pause halts queued work:** Insert `workforce_paused_scopes` (`scope_kind = 'organization'`, `scope_ref = <SYN_ORG_ID>`) and verify a second trigger / queued mutation halts immediately with `EMERGENCY_PAUSED` without affecting real customer workspaces.
9. **Verify founder Platform ↔ Business switch:** Spot-check authenticated founder session in `/command/workforce` confirming `domain_scope='platform'` isolation and zero leaked customer chats/secrets.
10. **Verify Tier 2 Vault honesty (optional probe):** Confirm `/command/vault` shows `HYBRID_CRON_*` as `unknown_external_store` (zero fake `missing`). Do NOT rotate production credentials unless separately authorized.
11. **Clean up synthetic fixtures & restore safe default:** Delete synthetic lead/detection test rows where permitted by triggers, reset `SYN` org policy back to `max_autonomy_level = 2`, resume pause record, and set `SYN` org back to `status = 'suspended'`.
12. **Confirm customer counts unchanged:** Re-query baseline counts from Step 1 and verify exact equality on all real customer records.

---

## 3. Transactional Hosted Migration Procedure (M23 — After Founder Auth)

1. Re-verify exact SHA-256 of all 4 SQL files against Section 1 above.
2. Apply each file individually inside an explicit transaction via `supabase db query --linked` recording exact version row (`20261222010000`–`20261222040000`, `70 → 74`).
3. Immediately assert: `RLS_MISSING = 0` across all 14 new tables, `ANON_TABLE_GRANTS = 0`, `ANON_RPC_GRANTS = 0`, `AUTH_RPC_GRANTS = 0` on `service_role`-only RPCs, `connected_accounts` untouched (`9 enc_v1`, `1 null`), existing `public.agents` default `lifecycle_state = 'active'`, `autonomy_level = 2`, `domain_scope = 'workspace'`.

## 4. Automated Deployment Pipeline

- Verify clean diff vs `origin/main` (`1f794e7` or successor), merge cleanly (NEVER force-push!).
- Push `main` → monitor existing GitHub Actions `Vercel Production Release` (`check.yml` + `vercel-deploy.yml`) with zero manual Vercel promotion unless explicitly instructed.
- Post-deploy live smoke: `/api/health`, `/api/mcp` stays `503`, `401` on all `22` new Workforce/Command Workforce routes, `/api/command/fleet` returns `sourceTable: 'receptionist_jobs'`, `/dashboard/workforce` & `/command/workforce` return `200`, customer counts unchanged.

## 5. Rollback & Recovery Boundaries

- **Application Rollback:** Vercel Instant Rollback to `dpl_CfdCk3kGxbjFgW6uAY41Cu1JA8Vp` (or preceding RC).
- **Database Safety:** All 4 Phase 4 migrations are **strictly additive**. Existing Phase 3 code runs cleanly against the additive schema.
- **Instant Runtime Stop:** Set `workforce_paused_scopes` (`global` / `organization` / `agent` / `connection`) via `/command/workforce` (step-up gated) to halt mutations without redeploying.
- **Zero Destructive Drops:** Never drop tables/columns containing execution or audit history during rollback.
