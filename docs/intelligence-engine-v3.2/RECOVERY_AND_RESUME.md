# Recovery and reproduction

Work in `C:\Web Apps\starx-flow` on `integration/sxie-v3-wave1`. Active branch HEAD is `8fd0457`; the existing 3.1 implementation is present in the working tree and recorded at `refs/checkpoints/sxie-v3.1-local-verification` (`216557e31fcf013600a027b18184198f252772aa`). The Phase 0 planning ref is `refs/checkpoints/sxie-v3.2-phase0`. It has 3.1 as its parent. Use these refs to inspect individual file versions. No reset is needed. The actual Git index and unrelated owner files are outside the planning snapshot.

**Resume at Phase 1 only after explicit owner approval.** Begin with the paired stage baseline for fact extraction and PostgreSQL retrieval using the approved measurement procedure. Do not repeat the completed Phase 0 audit. The previous app artifact and prior toolchain setup are preserved. [3.1 recovery and tools](../intelligence-engine-v3.1/RECOVERY_AND_RESUME.md)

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
$env:SXIE_NATIVE_BINDING = Join-Path $sxieTools 'starx-sxie-v31.win32-x64-msvc.node'
node --expose-gc --import tsx tests/test-sxie-native-parity.ts --benchmark
node --import tsx tests/test-sxie-performance-bench.ts --tcp --chunks=9600 --profile
node --import tsx tests/test-sxie-retrieval-correctness.ts --tcp
node tests/test-sxie-postgres-tcp.mjs
```

For the isolated Windows Rust stage profile, configure the existing MSVC-compatible Rust environment from the 3.0 recovery notes, set `CARGO_TARGET_DIR` to the existing external toolchain target directory, then run `cargo run --locked --offline --manifest-path crates/sxie-wave1/Cargo.toml --release --example profile_facts`.

## Existing Linux fixture

```powershell
wsl.exe -d StarX-SXIE-Verify --cd '/mnt/c/Web Apps/starx-flow' -- env -i PATH=/root/sxie-node/bin:/usr/bin:/bin SUPABASE_URL=http://127.0.0.1:9 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=placeholder-phase0 NEXT_PUBLIC_SUPABASE_ANON_KEY=placeholder-phase0 SXIE_NATIVE_BINDING=/root/starx-sxie-v31.linux-x64-gnu.node node --require ./tests/fixtures/sxie-env-guard.cjs --expose-gc /root/sxie-js/node_modules/tsx/dist/cli.mjs tests/test-sxie-native-parity.ts --benchmark
```

After approval, run the release and platform checks from [the roadmap](IMPLEMENTATION_ROADMAP.md). Use the previously documented packaged artifact and native fallback recipe for Linux. Never run the repository's hosted scheduler or deployment workflow as a local benchmark. Evidence for this planning checkpoint is stored under `docs/intelligence-engine-v3.2/evidence/`.
