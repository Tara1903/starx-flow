# Module runtime selection

Set a module's mode explicitly using the server environment. Each setting accepts `typescript`, `rust` or `shadow`. If absent, the module inherits `SXIE_NATIVE_MODE`. The default for all modules is TypeScript. An invalid setting resolves to TypeScript and an unavailable addon falls back. Shadow mode compares only pure computation and returns the reference result. Governance-sensitive context, policy and cognition are also compared on opt-in native execution.

| Module | Setting | Recommended | Measured and integration status |
|---|---|---|---|
| Knowledge facts | `SXIE_NATIVE_FACTS_MODE` | TypeScript | Windows PE and Linux ELF parity. Optimized Rust improved over Wave 1 and still trails TypeScript in paired large-fact runs. Existing publication workflow calls the wrapper |
| Context | `SXIE_NATIVE_CONTEXT_MODE` | TypeScript | Both native targets pass the reference cases. The real workspace path runs a verified comparison and retains the established model prompt. No latency advantage established |
| Cognitive | `SXIE_NATIVE_COGNITIVE_MODE` | TypeScript | Both native targets pass. Existing inbound orchestration calls the wrapper. Native conversion overhead exceeds the short TypeScript calculation |
| Decision | `SXIE_NATIVE_DECISION_MODE` | TypeScript | Both native targets pass. Inbound prompt-injection rejection now uses the shared decision boundary. No native operational advantage established |
| Forecast and utilization | `SXIE_NATIVE_PREDICTIVE_MODE` | TypeScript | Both native targets pass. Workspace overview now calls the forecast with persisted appointment observations. No native latency advantage established |

No workload threshold or asynchronous executor was enabled. A measured capacity or latency advantage under concurrency is required to justify either. Runtime selection depends on deployment configuration and has no customer-dependent switch.
