# Security, Privacy & Governance Specification

## 1. Preserved Security Invariants (Mandatory Release Gates)
- `authenticateStaffRequest` + workspace membership binding via `resolveValidOrganizationId`. Zero trust of client-supplied `organizationId` without verified membership.
- PQC Hybrid Service Auth (`starx-hybrid-sig-v1` Ed25519 + ML-DSA-65) on `/api/cron/process-jobs` and `pqc_service_keys` untouched.
- Strict `leads` RLS (`20261209060000`), `public`/`anon` revocations (`20261209030000`), `security definer` search path isolation (`20261209020000`), extensions in `extensions` schema (`20261209040000`).
- SSRF protections in `DocumentParser` (`::ffff:127.0.0.1`, loopback, link-local, metadata blocking) & Creem content safety filtering (`enforceAgentInputSafety` + `GEMINI_SAFETY_SETTINGS`).

## 2. Implemented controls

All ten new tables have RLS and service-role-only access. The graph, conflict and plan references retain workspace identity through composite foreign keys. The staff search checks current membership both in the request handler and in the SQL statement, and scopes both chunk and parent document. This route is separate from customer-facing answers. Local deny, mismatch and failure tests are recorded in VERIFICATION_EVIDENCE.md.

## 3. Planned controls
- **Sensitive Boundary:** Digital waivers (`waiver_submissions`) and health intake responses are explicitly excluded from `MultiTenantRAG`, `KnowledgeGraph`, `sxie_memories`, and `workspace_insights` generation.
- **Action Risk & Human Takeover:**
  - Models never bypass `ActionRegistry` permissions via text/tool call payloads.
  - When a conversation is in `control_mode = 'human'`, queued autonomous replies & non-essential side effects abort gracefully.
  - `external_comm`, `booking_mutation`, `financial`, and `destructive` actions check tenant policy + approval state before side-effect commit.
- **GDPR Lifecycle Extension (`privacy/gdprService`):** Customer erasure (`/api/gdpr/delete`) cleans customer memories in `sxie_memories` and customer `kg_entities`/`kg_edges`, while GDPR export (`/api/gdpr/export`) includes customer memory metadata cleanly.
