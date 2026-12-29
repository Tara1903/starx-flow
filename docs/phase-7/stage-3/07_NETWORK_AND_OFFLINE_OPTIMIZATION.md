# StarX Flow Phase 7, Stage 3 — Network & Offline Optimization

## 1. Baseline Bottlenecks Confirmed in `f2f48b95`
1. **Triple Ktor `HttpClient` Pools (`KoinModule.kt`):**
   - `StarXApiClient.kt:70`, `StarXVerticalsApiClient.kt:253`, and `StarXAgenticApiClient.kt:510` each instantiate their own `HttpClient()`, creating **3 separate OkHttp connection pools, thread dispatchers, and TLS session caches**.
   - **Fix:** Add `expect fun createSharedHttpClientEngine(): HttpClientEngine` (OkHttp shared pool on Android/Desktop, Darwin on iOS), inject one singleton `HttpClientEngine` + one shared `Json` instance through `KoinModule.kt` into all 3 clients! Preserve existing `StarXTokenProvider`, `X-Device-ID` attachment, workspace headers, and timeouts.
2. **Sequential Fan-Out in `StarXAgenticLiveBridge.kt` & `AndroidLiquidHost.kt`:**
   - `refreshStage25(null)` executes 7 independent HTTP endpoints sequentially.
   - `refreshWorkforceExtras()` loops sequentially over up to 5 `getWorkforceAgentDetail(agent.id)` calls.
   - `AndroidLiquidHost` runs `ORDERS` (`orders` + `invoices`) and `AUTOPILOT` (`objectives` + `approvals`) sequentially.
   - **Fix:** Parallelize with structured `coroutineScope { async {} }` keeping error isolation, scope checks, and cancellation propagation (`CancellationException` always rethrown).
3. **Offline Sync Invariants Preserved:**
   - Zero weakening of `clientMutationId` idempotency, `(userId, organizationId)` partitioning, `clearAllOnLogout()`, revoked-session rejection, or Class C approval gates.
   - Zero cross-tenant HTTP/memory response caching.
