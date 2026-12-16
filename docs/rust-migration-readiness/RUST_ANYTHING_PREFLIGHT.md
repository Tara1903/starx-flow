# Rust Anything Preflight Evaluation (`erkamyaman/rust-anything`)

**Inspected Upstream Repository:** `https://github.com/erkamyaman/rust-anything`  
**Latest Release Inspected:** `v6.1.0` (`2026-12-14T20:56:15Z`), License: **MIT**, Edition: `2024`, Minimum Rust (`rust-version`): **`1.97`**  
**Local Host Installation Status:** **NOT INSTALLED** (neither `rust-anything` nor `rustc`/`cargo` is installed on this Windows host; global Antigravity MCP config was intentionally left unmodified).

## 1. Inspected Capabilities & Security Profile
- **Workflow:** `analyze` / `profile` (zero-token static analysis) → `record` (executes TS tests/workloads on Node `22.6+`; current host Node is `v26.4.0`, compatible) → `bridge` (`napi-rs` / `wasm-bindgen` bindings) → `diff` / `gate` (differential behavioral replay checking return values, exceptions, stdout, side effects, and anti-cheat checks) → `lift`.
- **Release & Binary Verification:** Upstream `v6.1.0` provides signed `SHA256SUMS` (`e08cc6466069...`) across 7 release tarballs/zips, including Windows x64 (`rust-anything-v6.1.0-x86_64-pc-windows-msvc.zip`, SHA-256 prefix `853d7f429ada`).
- **Critical Windows & Antigravity Integration Constraint (From Upstream `docs/install.md`):**
  - Upstream `.mcp.json` expects `{ "mcpServers": { "rust-anything": { "command": "rust-anything", "args": ["mcp"] } } }` plus MCP Skills (`io.modelcontextprotocol/skills` -> `skill://rust-anything/SKILL.md`).
  - **Windows caveat:** Upstream explicitly documents: *"On Windows the plugin cannot start npm's `.cmd` shim, so use Scoop or Cargo there."*
  - Therefore on Windows, Antigravity should **NOT** rely on `npm install -g rust-anything`; use version-pinned Scoop or direct SHA-256-verified MSVC binary on `PATH` when authorized.

## 2. Version-Pinned Setup Procedure (Deferred Until Authorization)
```powershell
# 1. Install Rust >= 1.97 (winget/rustup MSVC toolchain)
# 2. Install SHA-256 verified Windows MSVC binary via Scoop or release zip:
scoop bucket add erkamyaman https://github.com/erkamyaman/scoop-bucket
scoop install erkamyaman/rust-anything@6.1.0
rust-anything --version
# 3. Inspect before wiring Antigravity MCP:
rust-anything setup --dry-run
rust-anything analyze .
```
- **Guardrail:** All `rust-anything record` runs MUST execute strictly against `tests/fixtures/sxie-golden-fixtures.ts` and loopback DB/mock adapters — never against `.env.local`, production Supabase, or live customer webhooks/emails.
