# Recovery and reproduction

Work in `C:\Web Apps\starx-flow` on `integration/sxie-v3-wave1`. Active branch HEAD is `8fd0457`; the existing 3.1 implementation is present in the working tree and recorded at `refs/checkpoints/sxie-v3.1-local-verification` (`216557e31fcf013600a027b18184198f252772aa`). The Phase 0 planning ref is `refs/checkpoints/sxie-v3.2-phase0`. It has 3.1 as its parent. Use these refs to inspect individual file versions. No reset is needed. The actual Git index and unrelated owner files are outside the planning snapshot.

Owner approved the roadmap at 09a2559. The first implementation recovery point is refs/checkpoints/sxie-v3.2-outbox. Start by reading TASK_STATUS.md for the latest verification status. The previous app artifact and prior toolchain setup are preserved. [3.1 recovery and tools](../intelligence-engine-v3.1/RECOVERY_AND_RESUME.md)

## Windows isolated fixture

Run in a disposable PowerShell process from the canonical checkout. This strips inherited application configuration and preloads the current repository's local-environment guard.

```powershell
$fixtureKeep = @('PATH','SystemRoot','WINDIR','TEMP','TMP','USERPROFILE','LOCALAPPDATA','APPDATA','COMSPEC','PATHEXT','OS','HOMEDRIVE','HOMEPATH','ProgramFiles','ProgramFiles(x86)','NUMBER_OF_PROCESSORS','PROCESSOR_ARCHITECTURE')
Get-ChildItem Env: | Where-Object { $_.Name -notin $fixtureKeep } | ForEach-Object {
  [Environment]::SetEnvironmentVariable($_.Name, $null, 'Process')
}
$env:SUPABASE_URL = 'http://127.0.0.1:9'
$env:NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9'
$env:SUPABASE_SERVICE_ROLE_KEY = 'placeholder-phase0'
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY = 'placeholder-phase0'
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:NODE_OPTIONS = '--require "' + (Resolve-Path 'tests/fixtures/sxie-env-guard.cjs').Path.Replace([char]92,[char]47) + '"'
$sxieTools = Join-Path $env:LOCALAPPDATA 'StarX-SXIE-v3'
$env:SXIE_NATIVE_BINDING = Join-Path $sxieTools 'starx-sxie-v32.win32-x64-msvc.node'
node --expose-gc --import tsx tests/test-sxie-native-parity.ts --benchmark
node --import tsx tests/test-sxie-performance-bench.ts --tcp --chunks=9600 --profile
node --import tsx tests/test-sxie-retrieval-correctness.ts --tcp
node tests/test-sxie-postgres-tcp.mjs
```

For the isolated Windows Rust stage profile, configure the existing MSVC-compatible Rust environment from the 3.0 recovery notes, set `CARGO_TARGET_DIR` to the existing external toolchain target directory, then run `cargo run --locked --offline --manifest-path crates/sxie-wave1/Cargo.toml --release --example profile_facts`.

## Existing Linux fixture

```powershell
wsl.exe -d StarX-SXIE-Verify --cd '/mnt/c/Web Apps/starx-flow' -- env -i PATH=/root/sxie-node/bin:/usr/bin:/bin SUPABASE_URL=http://127.0.0.1:9 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=placeholder-phase0 NEXT_PUBLIC_SUPABASE_ANON_KEY=placeholder-phase0 SXIE_NATIVE_BINDING=/root/starx-sxie-v32.linux-x64-gnu.node node --require ./tests/fixtures/sxie-env-guard.cjs --expose-gc /root/sxie-js/node_modules/tsx/dist/cli.mjs tests/test-sxie-native-parity.ts --benchmark
```

For local verification, run the release and platform checks from [the roadmap](IMPLEMENTATION_ROADMAP.md). Use the previously documented packaged artifact and native fallback recipe for Linux. Never run the repository's hosted scheduler or deployment workflow as a local benchmark. Evidence for this work is stored under `docs/intelligence-engine-v3.2/evidence/`.

## Local checkpoint chain

| Ref | Contents |
|---|---|
| refs/checkpoints/sxie-v3.2-phase0 | Owner-approved plan and reproducible discovery evidence |
| refs/checkpoints/sxie-v3.2-outbox | Durable enqueue, restart, reconciliation, tenant scope and worker acknowledgement checks |
| refs/checkpoints/sxie-v3.2-optimization | Scoped context, fact kernel and SQL experiment |
| refs/checkpoints/sxie-v3.2-verification-in-progress | Verified production artifact, frozen TypeScript fallback, TCP and platform evidence before soak completed |
| refs/checkpoints/sxie-v3.2-local-verification | Final local source and evidence. Consult TASK_STATUS.md for acceptance status |

Compare checkpoint versions with git show or git diff. The snapshot uses a temporary index and parent-linked local refs. No changes to the integration branch tip or main index are needed. The experimental SQL fixture sits outside supabase/migrations.

To repeat the paired TypeScript experiment set SXIE_BASELINE_TS_MODULE to the exported Phase 0 factExtractor.ts (store it with an .mts extension) and use --benchmark --typescript-only --samples=1000. Set SXIE_WAVE1_BASELINE_BINDING to the 3.1 addon for native comparison. Alternate SXIE_BENCH_ORDER between forward and reverse. Reproduce rank projection with --rank-projection-trial on retrieval correctness and the TCP benchmark. Verify context with tests/test-sxie-context-scheduling.ts in the loopback fixture environment.

The Windows production artifact has build ID 9rbhQMTK5wUOGUnUTyBKY. Stage the released Linux addon with scripts/sxie-native-artifact.mjs before a compatible build and run verify-trace afterwards. The local WSL packaging helper is downloads/sxie-v32-final-linux-http.sh under the existing tool root. It installs production dependencies in a disposable Linux directory and tests both packaged and missing-addon modes.

For sustained comparison use the fixture guard above and run the built production artifact with `node tests/test-sxie-native-http.mjs --clients=4 --soak-seconds=900`. The one-process TypeScript soak checks four fixture payloads, validates every response against its expected output and samples runtime and memory every 30 seconds. The same harness supports bounded 16 and 32 client bursts via `--clients=16` and `--clients=32`.

The packaged final archive has recorded byte count and SHA-256 alongside the Windows addon digest. The file stays within the existing local tool root under downloads/sxie-v32-final-linux-artifact.tar. [Final artifact checksums](evidence/final-artifact-sha256.jsonl)
