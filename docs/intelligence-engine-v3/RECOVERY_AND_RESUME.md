# StarX Intelligence Engine 3.0 recovery checkpoint

Resume in `C:\Web Apps\starx-flow` on `integration/sxie-v3-wave1` at `8fd0457` plus the local changes. `docs/development/execution-state.json` records the current state. The release default is TypeScript. The native path is available for local verification and the performance and deployment gates remain open.

## Local PostgreSQL

The user-local fixture root is `%LOCALAPPDATA%\StarX-SXIE-v3`. The portable PostgreSQL 17.12 installation is under `postgres-17.12-4\pgsql`, with data in `pgdata`. It listens only on IPv4 loopback at `127.0.0.1:55437` with SCRAM authentication. Use the existing user-local `pgpass.conf`. Test databases have a generated `sxie_v3_` name and are dropped by the fixture. PostgreSQL has no registered Windows service.

```powershell
$sxieRoot = Join-Path $env:LOCALAPPDATA 'StarX-SXIE-v3'
$sxiePgCtl = Join-Path $sxieRoot 'postgres-17.12-4/pgsql/bin/pg_ctl.exe'
& $sxiePgCtl status -D (Join-Path $sxieRoot 'pgdata')
# Run only if the local instance is stopped.
& $sxiePgCtl start -w -D (Join-Path $sxieRoot 'pgdata') -l (Join-Path $sxieRoot 'pg-session.log')
```

Use a clean process environment. Preserve Windows process essentials and remove inherited application credentials. Set both Supabase URL variables to `http://127.0.0.1:9`, with placeholder service-role and anon keys, and set `NODE_OPTIONS` to `--require "C:/Web Apps/starx-flow/tests/fixtures/sxie-env-guard.cjs"` so the checkout's environment files are skipped. The HTTP test and action registry fixture supply their own loopback endpoint.

```powershell
node tests/test-sxie-postgres-tcp.mjs
npx --no-install tsx tests/test-sxie-retrieval-correctness.ts --tcp
npx --no-install tsx tests/test-sxie-performance-bench.ts --tcp
node tests/test-migration-replay.mjs
```

## Native release builds and differential checks

On Windows use the user-local `cargo\bin` and `rustup` homes, the installed stable `x86_64-pc-windows-msvc` target, the toolchain's bundled `rust-lld.exe` and the xwin Microsoft CRT, SDK `ucrt`, and SDK `um` x86-64 libraries in `msvc-sdk`. Set `CARGO_TARGET_DIR` outside the checkout. Build with `cargo build --manifest-path crates/sxie-wave1/Cargo.toml --locked --release --features node` and copy the DLL to `starx-sxie-wave1.win32-x64-msvc.node` in the tool root. Set `SXIE_NATIVE_BINDING` to that absolute path.

On `StarX-SXIE-Verify` in WSL2 use the same checkout through `/mnt/c/Web Apps/starx-flow`. Build with stable `x86_64-unknown-linux-gnu` and GCC 13.3, and copy the shared object to the local WSL native fixture path `/root/starx-sxie-wave1.linux-x64-gnu.node`. The local setup recipe is stored in the tool root under `downloads/native-linux-verify.sh`.

```powershell
node --import tsx --expose-gc tests/test-sxie-native-parity.ts
node --import tsx --expose-gc tests/test-sxie-native-parity.ts --benchmark
npm run build
node tests/test-sxie-native-http.mjs --chromium
```

The HTTP test starts its own short-lived Next.js servers and binds to random loopback ports. In Linux, stage the same built `.next/server`, `.next/static` and root `.next` files, package manifests, production config and HTTP fixture on the WSL Linux filesystem. The verification recipe is in the local tool directory at `downloads/linux-http-artifact.sh`. Install lockfile production packages inside that artifact directory and run the fixture without `--chromium`. For a hosted rehearsal, resolve artifact packaging and run a target-specific load and rollback check before any default switch. Inspect the [engineering report](FINAL_ENGINEERING_REPORT.md) for the remaining performance and verification limits.
