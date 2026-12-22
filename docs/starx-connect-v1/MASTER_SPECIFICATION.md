# StarX Connect V1 — Master Specification (Phase 5)

**Status:** `PLANNING_COMPLETE_M00_M02_AWAITING_FOUNDER_APPROVAL`  
**Phase:** 5 of 8  
**Branch:** `feat/starx-connect-v1` (branched cleanly from production `e1e2d909a007600ecbc2a50576f816026b3e1300`)  
**Canonical Production Domain:** `https://starx-flow.runs-on.dev/`  
**Target Acceptance Score:** Evidence-supported `9.7/10` (never `10/10`)  
**Additional Expenditure Authorized:** `₹0`  
**Implementation Gate:** **STOPPED before M03 implementation awaiting explicit founder approval.**

---

## 1. Mission & Product Boundary

StarX Connect V1 transforms StarX Flow from a standalone AI Business Operating System into a securely accessible, interoperable intelligence and execution platform for external AI assistants, coding agents, and developer applications.

**Authoritative responsibility boundaries (strictly non-overlapping):**
- **StarX Intelligence Engine (Phase 1):** Understands, retrieves, reasons, and produces grounded decisions.
- **StarX Command 2.0 (Phase 2):** Governs and operates the platform across 12 divisions.
- **StarX Autopilot & Unified Tool Gateway (Phase 3):** Executes governed business operations with 20-step verification, approvals, budgets, and audit.
- **StarX Agentic Workforce V1 (Phase 4):** Specialized digital employees, teams, and durable DAG execution (outbound integrations).
- **StarX Connect V1 (Phase 5):** **Inbound** interoperable protocol, OAuth 2.1, Developer REST API, SDK, host plugins/skills, onboarding orchestration, interactive MCP App UIs, and marketplace readiness.

StarX Connect is **not** a second intelligence engine, **not** a second workflow runtime, and **not** a competing tool gateway. External AI assistants propose/request actions; StarX Flow independently authenticates, authorizes, validates, executes, verifies, accounts for, and audits them.

## 2. Hard Constraints

- `₹0` additional expenditure (no paid VPS, DB, monitoring, APIs, or paid marketplace accounts).
- Public `/api/mcp` remains **HTTP `503`** in production until explicit M27 authorization.
- Preserve all customer data, live subscriptions, owner-modified files, `docs/audit/` (immutable `58cc08a`), Phase 4 carry-forward items, Meta App Review dependency, and paused founder-assisted Sales Ops (`SALES_MCP_ENABLED`).
- Zero unrestricted SQL, shell, filesystem execution, platform admin credential exposure, or founder impersonation via external tools.
- Zero force-pushes, zero Push Protection bypasses, zero blanket `supabase db push`, zero fabricated approvals or recommendations.
- Do **not** start Phase 6 (customer-wide consolidation) or Phase 7 (Kotlin Multiplatform).

## 3. Scope Summary (M00–M27)

- **Planning (Completed here):** `M00` Repository Audit, `M01` Official Platform & Standard Research, `M02` Architecture/Security/Contracts.
- **Implementation (Awaiting approval):** `M03` Stateless Remote MCP Server → `M04` OAuth 2.1 + PKCE + CIMD/DCR + Refresh Rotation → `M05` Consent UI & 12-Way Permission Intersection → `M06` Canonical Capability Registry (`58` tools) → `M07` Unified Tool Gateway Adapter → `M08` `/api/developer/v1/` REST API & OpenAPI 3.1 → `M09` Agentic Customer Onboarding → `M10` Full External Capability Catalog → `M11` Typed TypeScript SDK (`packages/developer-sdk`) → `M12` Website Widget Hardening & Coding-Agent Workflows → `M13` `io.modelcontextprotocol/ui` Interactive Apps → `M14` ChatGPT → `M15` Codex → `M16` Antigravity → `M17` Claude & Claude Code → `M18` VS Code & Copilot → `M19` Cursor, Windsurf & Generic Interop Client → `M20` Customer `/dashboard/connect` → `M21` Command `/command/connect` → `M22` Public `/docs/connect` & `llms.txt` → `M23` Marketplace Packages & Assets → `M24` Hardening → `M25` Integrated Local Acceptance & Authenticated Playwright UI → `M26` Hosted Migration Preflight & Founder Authorization → `M27` Controlled Production Release & Authorized Activation.

## 4. Persistent Documentation Index (`docs/starx-connect-v1/`)

All 23 required engineering documents live in this directory and are indexed in `docs/development/execution-state.json`. Every future session can resume solely from these records plus Git state.
