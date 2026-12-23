# Recovery State — Phase 5.1 (M16 Production Gate)

- **State:** `M03_M15_LOCAL_COMPLETE_AWAITING_M16_PROD_APPROVAL`
- **Branch:** `feat/phase-5.1-resource-efficiency` (branched from `7c94e0a`; `main` untouched at `5b620fc`)
- **Active Production Deployment:** `dpl_9kWfi2wGiwvr5M9SH2oZvLAm1fQF` (untouched)
- **Hosted Supabase:** `iotuxpcqewdzvqzncpad` (`ap-northeast-1`, PG 17.6, Free plan, ledger `77`, `pg_net 0.20.0`, untouched)
- **Spend:** `₹0` | **Prod Mutations:** `0` | **Prod Retention Deletes:** `0` | **Prod Extension Upgrades:** `0`

## Exact Migration SHA-256 Allowlist (Not Applied to Prod Yet)
1. `supabase/migrations/20261223040000_phase51_scheduler_gate_and_retention.sql` — `E48013FCF459FAA4F3D5DE3F53A990D24615B6DCF5BAF3B18FAE97D6F362CE0F`
2. `supabase/migrations/20261223050000_phase51_write_amp_and_insights.sql` — `1FE546DF080EDFF7A2E3008B2CA146F66C15AD3E7525D535F8F87B5A4FCE9A88`
3. `supabase/migrations/20261223060000_phase51_connect_and_entitlements_atomic.sql` — `CCD4DF0C44292E7DC92DB2DF74748FEE248A9FF80CBA66C5D864D3B9905F88B4`

## Key Unresolved External Items
1. Confirm Vercel project filter & reporting period (`2.5 GB` FDT, `232K` CDN, `75.6K` ISR reads).
2. Decide Vercel Function Region (`bom1::iad1` discovered → `sin1`/`hnd1`/`bom1`).
3. Monitor Supabase Postgres patch availability for `pg_net >= 0.20.3`.
4. Run quiet 24h `scripts/phase51-db-snapshot.sql` delta to resolve `136.21 GiB` temp-IO mystery.
5. Authorize M16 migration push, GHA deploy, and (optionally) `SCHEDULER_RETENTION_ENABLED=true`.
