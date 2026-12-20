# StarX Command 2.0 — Test Strategy (60-Scenario Matrix)

**Status:** `REVISED_PHASE_0_PLANNING_ONLY`  
Covers all 12 divisions across unit, integration, DB/migration, API contract, E2E, security, visual, responsive, accessibility, performance, and recovery layers. Always preserves existing 35 CI checks + `scan:secrets` + `lint` + `test:seo` + `test:integrity` + `test:security` + `build` + `test:seo:build`.

---

## 1. Test Layers & Budgets
- **Static:** `tsc --noEmit`, `audit-design-consistency.ts`, `scan-secrets.cjs`, `test:seo:build`.
- **DB:** `test-migration-replay.mjs` (001→latest) + PG `17.12` TCP replay (`Category A` RLS, `platform_audit_logs` immutability trigger, `f100_campaigns_read` fix, last-founder check, `sxie_action_executions` `domain_scope` + anti-self-approval, concurrent quota admission).
- **API:** Every `/api/command/*` route checks `401` pre-validation, `403` permission/CSRF/cross-tenant, `428` step-up, `429` distributed rate limit, `400` Zod, correlation ID, and zero secret/raw-error leaks.
- **Playwright E2E & Visual:** Clean temp-copy build (`tests/user-behavior/run.mjs` pattern, zero `.env.local` leak). All **12 divisions** captured at `1440×900`, `1280×720`, `390×844` (loading, empty, unavailable, error, forbidden, drawers, dialogs, context banners, `Ctrl/Cmd+K`).
- **Performance Budgets (measured w/ env & sample size; never labeled prod if synthetic):** Overview `p95 <= 300ms`, Search `p95 <= 250ms`, Paginated tables `p95 <= 250ms`, Eval/Executive streaming documented honestly.

---

## 2. Preserved Mandatory Scenarios (`1`–`40`)
*(Full details retained from Phase 0 baseline:)*  
1. Founder platform↔workspace switch · 2. Workspace owner denied on `/command` · 3. Unauthorized platform role denied · 4. Cross-workspace blocked without active grant · 5. Existing subs intact · 6. No `$99` replacing `$19` · 7. Annual `$190/$290/$590/$990` consistent · 8. 7-day trial correct · 9. Offer withdrawal blocks new redemption · 10. Historical offer commitments preserved · 11. Concurrent quota enforcement · 12. Parent/origin usage attribution · 13. Zero secrets/vendor names in customer UI · 14. Failed credential rotation preserves active key · 15. Successful rotation + rollback · 16. NVIDIA Lightning works · 17. Gemini Flash-Lite fallback works · 18. Provider SSE compat (distinguished from `ModelGateway.stream()`!) · 19. Native tool calling works · 20. Structured JSON works · 21. Scheduled Fleet completes · 22. Fleet retry no duplicate settlement · 23. Integration diagnostics respect perms · 24. Immutable `platform_audit_logs` on every privileged op · 25. Feature flag scope precedence · 26. Release workflow functional · 27. Failed ops show honest status + correlation ID · 28. Sensitive data excluded from logs · 29. Customer Domain A intact · 30. Responsive critical flows · 31. `super_admin` fixed on `platformAdmin.ts` · 32. Recurring add-on webhook idempotent + 12m expiry · 33. `BillingMarketplacePanel` shows real `amount` (not `$0.00`) · 34. Sales self-promo & `jti` replay blocked · 35. `Ctrl/Cmd+K` single palette (no `AdminToolbar` collision) · 36. Zero `sales.workspace.denied` sidebar spam · 37. Safe CSV formula escaping · 38. Legacy `test-admin-audit.ts` passes · 39. Non-destructive suspend preserves data · 40. `set_manual_workspace_billing` allows `single_platform` & Pro copy = `5 workspaces`.

---

## 3. Newly Required Scenarios for Definitive 12 Divisions (`41`–`60`)

| # | Scenario | Div | Target Suite |
|---:|---|---:|---|
| 41 | Website draft creation, validation, signed `noindex` preview, publish & rollback | `04` | `test-command-2-website.ts` + PW |
| 42 | Website SEO/AEO/GEO/LLMO metadata validation & `llms*.txt` truthfulness blocker (rejects `"14-day trial"`, `"10 workspaces"`, fake certs) | `04` | `test-command-2-website.ts` + `test:seo:build` |
| 43 | Public pricing sync reads active catalog (prevents freeform `$99`/`$19` drift) | `04`/`05` | `test-command-2-commercial.ts` |
| 44 | Website content permission boundaries + zero XSS/JS injection + WebGL routes untouched | `04` | `test-command-2-website.ts` |
| 45 | Media delete blocked with `409 ASSET_IN_USE` when referenced by published version | `04` | `test-command-2-website.ts` |
| 46 | Vault credential redaction across API responses, logs, exports, and Executive AI context | `03`/`12` | `test-command-2-vault.ts` |
| 47 | Root infrastructure secrets remain non-editable/non-stored in DB vault | `03` | `test-command-2-vault.ts` |
| 48 | Developer API key hash-only storage, plaintext shown once, scope check, revoke | `09` | `test-command-2-developer.ts` |
| 49 | Webhook replay protection & refusal to blindly replay irreversible operations | `09` | `test-command-2-integrations.ts` |
| 50 | Config 9-stage lifecycle: optimistic lock `409`, publish, cache bust, rollback | `10` | `test-command-2-config.ts` |
| 51 | Protected config invariants (`auth`, `audit`, `health`, `meta.require_approval`) cannot be disabled | `10` | `test-command-2-config.ts` |
| 52 | Growth workspace isolation & outreach pause strictly respected (`Metricool = not_integrated`) | `07` | `test-command-2-growth.ts` |
| 53 | `f100_campaigns_read` RLS blocks ordinary customer accounts from reading unpublished campaigns | `05`/`07` | PG `17.12` TCP test |
| 54 | Executive Intelligence grounded response enforces Facts/Estimates/Inferences/Missing separation | `12` | `test-command-2-executive.ts` |
| 55 | Executive Intelligence tool authorization & zero customer credit debit | `12` | `test-command-2-executive.ts` |
| 56 | Executive Class C approval seals snapshot in `sxie_action_executions` + requires Step-Up | `12` | `test-command-2-executive-actions.ts` |
| 57 | AI self-approval strictly rejected (`requested_by_actor_type='ai_executive'` vs human reviewer) | `12` | PG TCP + API test |
| 58 | AI prompt injection in customer/incident/webhook text cannot elevate permissions or invoke Class C/D | `11`/`12` | `test-command-2-ai-security.ts` |
| 59 | Cross-division audit consistency (every mutation across Div 01–12 emits correlated `platform_audit_logs`) | `11` | `test-command-2-audit.ts` |
| 60 | Actual operational data integrity (zero fake charts, `Unavailable` never `0`, `ModelGateway.stream` labeled honestly) | `01`/`02` | PW + API contract |
