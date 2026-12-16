# Rust Hosting & Deployment Feasibility Assessment (₹0 Extra Spend)

**Inspected Project Hosting Config:** [vercel.json](file:///c:/Web%20Apps/starx-flow/vercel.json) (`framework: "nextjs"`, daily `/api/cron/process-jobs` schedule `0 8 * * *`), Vercel Hobby account + Supabase (`iotuxpcqewdzvqzncpad`).

## 1. Deployment Models Compared Within Zero-Spend Constraint

| Architecture Option | Feasibility on Existing Stack | Resource & Platform Constraints | Verdict |
|---|---|---|---|
| **A. Native `napi-rs` Rust Modules Loaded by Next.js Node Serverless Functions** | **High** (zero new infra, runs inside existing Next.js Vercel routes) | Requires compiling cross-platform `x86_64-unknown-linux-gnu` `.node` prebuilds alongside `x86_64-pc-windows-msvc` for local Windows dev | **Recommended for Tier 1–2 Pure Engines** |
| **B. Vercel Official Native Rust Runtime (`vercel_runtime` / Fluid Compute)** | **Moderate** (`api/**/*.rs` routes supported officially on Vercel Fluid Compute with streaming) | Splitting routes between Next.js and `api/*.rs` can complicate shared Next.js middleware/cookie session handling and build limits on Vercel Hobby | Viable incrementally for stateless worker/compute endpoints |
| **C. WebAssembly (`wasm-bindgen` / `wasm32-unknown-unknown`) in Node/Edge** | **High Portability** (single `.wasm` artifact runs identically on Windows + Linux Vercel + Edge) | No raw TCP sockets or multithreaded CPU inside Edge WASM; best for pure parsing, fact extraction, scoring, and SHA-256 helpers | **Strong Backup to `napi-rs`** |
| **D. Standalone Rust Microservice / VPS / Dedicated Queue** | **REJECTED under ₹0 rule** | Requires paid VPS/container hosting outside existing Vercel + Supabase plan | **BLOCKED (Unapproved spend)** |
| **E. Retained TypeScript Runtime Fallback** | **100% Operational Today** | If any native build or Vercel bundle limit blocks Rust cutover, retained TS (`src/lib/sxie/*`) remains drop-in complete | Zero-risk fallback preserved |
