# Memory & Context Architecture 2.0

## 1. Memory Tiers (`MemoryEngine`)
| Tier | Purpose | Storage | Governance & Expiration |
|---|---|---|---|
| **Working** | Active turn state, open clarifications, transient tool outputs | `sxie_memories` (`tier='working'`) | Short TTL (default `2h`–`24h`), auto-expired |
| **Semantic** | Owner-approved business facts & operational norms | `sxie_memories` (`tier='semantic'`) + provenance | Must cite `source_ref`; model cannot promote unapproved facts |
| **Episodic** | Concise summaries of past resolved threads, completed bookings/orders | `sxie_memories` (`tier='episodic'`) | Reference canonical IDs (`conversation_id`, `appointment_id`), default `180d` retention |
| **Customer** | Verified communication preferences, consented notes, commitments | `sxie_memories` (`tier='customer'`, `lead_id`) | Subject to consent & included in GDPR export/erasure (`gdpr/delete`) |
| **Operational** | Active multi-step plans, pending approvals, retry checkpoints | `sxie_execution_plans` & `sxie_memories` (`tier='operational'`) | Cleared on terminal completion/expiry |

## 2. Safeguards & GDPR Compliance
- **Zero Cross-Tenant Memory:** Every read/write scoped by verified `organization_id` + RLS; `lead_id` verified against org ownership.
- **No Unvalidated AI Authority:** AI tool `saveCustomerPreference` writes validated key/value pairs under `customer` memory with key allowlist/length cap, never elevating pricing, roles, or business policies.
- **Zero Sensitive Intake Leakage:** Digital waivers & health intake submissions remain strictly excluded from AI semantic indexes and customer memory summaries.

## 3. Context Assembly Engine (`ContextAssembler 2.0`)
- Parallel loading only of relevant sources (skip catalog search unless intent touches products/pricing/catalog; run custom industry lookup inside main `Promise.all`).
- Deterministic Section Budgeting: allocate strict token envelopes across Layers 1–7, compressing redundant verbose instructions and deduplicating overlapping RAG chunks to reduce prompt bloat by >=25% (`baseline: ~2,610` tokens -> target `<= 1,900` tokens on baseline workload).
