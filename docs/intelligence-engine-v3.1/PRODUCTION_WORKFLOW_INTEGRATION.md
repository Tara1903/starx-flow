# Business workflow integration

| Workflow | Integrated boundary | Result |
|---|---|---|
| Knowledge publication | `src/lib/sxie/knowledge/publication.ts` → fact wrapper | Existing authorized customer publication extracts bounded graph facts. Sensitive content policy remains in TypeScript |
| Inbound customer messages | `src/lib/ai/orchestrator.ts` → cognitive and decision wrappers | The decision engine serves the existing prompt-injection rejection path. Human handoff, entitlement gates and high-severity conflict handling retain their existing boundaries |
| Verified workforce context | `src/lib/ai/contextAssembler.ts` → context wrapper | Compares the budgeted result and emits aggregate-only measurements. Existing provider prompt composition remains authoritative |
| Workspace analytics | `/api/sxie/overview` → scoped PostgreSQL series → forecast wrapper | Uses persisted completed UTC days with observed booking history. Cross-workspace source access denied by the database |
| Governed tool proposals | Existing registry, plans endpoint and action endpoint | Stores and reviews immutable proposals. Dispatch permission is independent from native comparisons |
| Automation | `drainSxieBackgroundWork` → governed task and reply path | PostgreSQL-backed follow-up and approved outbound path. Unmapped workflow actions return an explicit failure |
| Customer memory | Governed memory engine and scoped context enrichment | Persisted TypeScript memory policy and consent boundary |

An inbound Web workflow benchmark ran the actual orchestrator and provider response processing with a synthetic, intercepted model transport and isolated database responses. Each mode sent 32 simulated model requests, with 30 timed after warm-up. TypeScript p50 was 31.177 ms, Rust 31.241 ms and shadow 31.712 ms. Mean simulated provider time was 24.014–24.790 ms. The fixture blocked remaining network requests and measured no live inference or provider latency. Replacement of the active model prompt and provider-confirmed end-to-end measurements remain open. [Workflow samples](evidence/workflow-simulated-windows.jsonl)
