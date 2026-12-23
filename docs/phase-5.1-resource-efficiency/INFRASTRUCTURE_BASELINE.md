# Infrastructure Baseline (Updated M03–M15)

- **Supabase Plan:** **Free** (`iotuxpcqewdzvqzncpad`, `ap-northeast-1` Tokyo, PG 17.6 `aarch64`, Read replicas: `None`)
- **Snapshot `2026-12-23 ~15:58–15:59 IST`:** Disk IO balance **`70%`** (declining Dec 16–23), Compute **`69%`**, CPU **`15%`**, Memory **`69%`**, Disk utilization **`22%`**, DB `163 MB`, WAL `96 MB`, System `170.6 MB`.
- **Key PG Settings Verified (`m03_report`):** `shared_buffers = 224MB`, `work_mem = 2184kB`, `maintenance_work_mem = 32MB`, `wal_buffers = 492 × 8kB (3.84 MiB)`, `wal_level = logical`, `wal_compression = zstd`, `checkpoint_timeout = 300s`, `max_wal_size = 1024MB`, `pg_stat_statements.track = top`, `pg_stat_statements.max = 5000`, `cron.log_run = on` (`postmaster`), `pg_net.ttl = 6 hours`, `pg_net.batch_size = 200`, `pg_net = 0.20.0` (max available in image!).
- **Publications Verified:** `supabase_realtime` (`puballtables = false`, **`0` `public` tables published!**), `supabase_realtime_messages_publication`.
- **Vercel Dashboard Evidence *(filter & reporting period UNVERIFIED!)*:** FDT `2.5 GB`, FOT `987.42 MB`, CDN Requests `232,000`, CDN CPU `1m 26s`, ISR Reads `75,600`, ISR Writes `105`.

## Critical Discovery — Actual Vercel Compute Region (`bom1::iad1`)

`scripts/phase51-region-benchmark.mjs` inspected live `x-vercel-id` headers across two runs:
- **`bom1::iad1::47fnh-...`** — `bom1` (Mumbai) is **only the CDN edge POP**; serverless functions actually execute in **`iad1` (US East — Northern Virginia)**!
- Every uncached API/Connect/SSR request traverses **India (`bom1`) → US East (`iad1`) → Supabase Tokyo (`ap-northeast-1`) → `iad1` → `bom1`** (~`25,000+ km` triangle!).
- Measured zero-DB `/.well-known/oauth-protected-resource`: warm p50 **`496.4–527.2 ms`**, warm p95 **`533.8–542.8 ms`**, cold **`749.1–1,359.8 ms`**.
- Measured `https://iotuxpcqewdzvqzncpad.supabase.co/rest/v1/`: warm p50 **`33.0–38.2 ms`** *(Cloudflare BOM POP `401`, NOT Tokyo origin RTT!)*.

### Modeled Connect Latency (`n=6` anchor + M27 `2.2–2.6s` live baseline)

| Placement & Path | Modeled p50 (ms) | Notes |
|---|---|---|
| Current `iad1`, 7 sequential hops *(pre-Phase 5.1)* | `1,686` *(real M27: `2,211–2,631`)* | Dominated by `iad1 ↔ Tokyo` RTT × 7 |
| Current `iad1`, **1 atomic RPC** *(Phase 5.1 code only)* | **`666`** (`-60%` modeled!) | Keeps India→`iad1` `~496 ms` floor |
| `bom1` (Mumbai), 1 atomic RPC *(owner-gated `₹0`)* | **`~180`** | Fastest India SSR + `~115ms` Mumbai→Tokyo |
| `sin1` (Singapore), 1 atomic RPC *(owner-gated `₹0`)* | **`~180`** | Balanced APAC hub (`~95ms` + `~70ms`) |
| `hnd1` (Tokyo), 1 atomic RPC *(owner-gated `₹0`)* | **`~163`** | Co-located with Supabase (`~8ms` DB hop), global trade-off for EU/US |

**Recommendation:** After deploying Phase 5.1 (`1`-RPC consolidation), benchmark **`sin1` vs `hnd1` vs `bom1`** via `vercel.json` `"regions"` (owner-approved `₹0` config change; **NOT changed yet**).
