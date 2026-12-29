# StarX Flow Phase 7, Stage 3 — Compose Runtime & Startup Optimization

## 1. Eager List Virtualization (`StarXPrimaryScreens.kt`, `StarXIntelligenceAndSystemScreens.kt`)
Baseline audit of `mobile/app-ui/src/commonMain` found **`0` `LazyColumn` / `LazyRow` usages** — all scrolling record feeds used `verticalScroll(rememberScrollState())` + `.forEach { ... }`, eagerly composing and retaining every row!
- **Stage 3 Targeted Conversions (bounded layout height, stable `key`, explicit `contentType`):**
  - `UnifiedInboxScreen`: thread list (`key = { it.id }`, `contentType = "conv"`) and message list (`key = { it.id }`, `contentType = "msg"`).
  - `CrmScreen`: Table view rows (`key = { it.id }`, `contentType = "lead"`).
  - `TasksScreen`: task list (`key = { it.id }`, `contentType = "task"`).
  - `OrdersAndBillingScreen`: order list (`key = { it.id }`, `contentType = "order"`).
  - `NotificationsScreen`: alert list (`key = { it.id }`, `contentType = "alert"`).
  - `KnowledgeScreen`: document list (`key = { it.id }`, `contentType = "doc"`).
- **Guardrail:** Keep short fixed control rows (2–6 chips/tabs) and small bounded dashboard summaries (`take(2..3)`) as `Row`/`Column` so we never introduce illegal nested scroll containers!

## 2. Startup & Initialization Optimization
- **`StarXPreferencesStore`:** Add `snapshot: Flow<StarXPreferencesSnapshot>` reading all 4 keys in **1 DataStore emission** instead of 4 sequential `.first()` calls (`AndroidLiquidHost.kt` lines 124–134).
- **`AndroidLiquidHost` & `MainActivity`:** Combine DataStore reads into 1 single read; avoid blocking first-frame UI composition unnecessarily while strictly preserving synchronous `EnvironmentConfig.configure(...)` security setup.
- **`StarXAgenticLiveBridge`:** Convert sequential `refreshStage25(null)` (7 endpoints) and `refreshWorkforceExtras()` (up to 5 agent detail calls) into bounded parallel `coroutineScope` fan-out!
- **`AndroidLiquidHost`:** Parallelize `ORDERS` (`orders` + `invoices`) and `AUTOPILOT` (`objectives` + `approvals`) refresh calls.

## 3. Recomposition & Allocation Audit
- Use `remember(...)` for filtered lists (`filtered = remember(source, query, filter) { ... }`) in large screens so typing/hovering unrelated state doesn't re-filter/re-sort entire record collections.
- Never add `@Stable` / `@Immutable` blindly unless fields are strictly immutable or backed by Compose Snapshot state.
