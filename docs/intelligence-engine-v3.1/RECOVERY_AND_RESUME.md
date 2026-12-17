# Recovery

Canonical checkout is C:\Web Apps\starx-flow on integration/sxie-v3-wave1. The pre-change checkpoint is refs/checkpoints/sxie-v3.1-wave1, commit 21e6f0bab2a59bb8e867cc5f3b41ad57304e06ff with parent 8fd0457. It captures the completed Wave 1 implementation and evidence. Inspect with git show or compare with git diff before restoring individual files. The user index and unrelated untracked paths are outside the snapshot.

Use the previous [local toolchain and fixture recipe](../intelligence-engine-v3/RECOVERY_AND_RESUME.md). Work from the persistent phase ledger and release gate evidence.

The verified 3.1 state is available through `refs/checkpoints/sxie-v3.1-local-verification`. It preserves the Wave 1 checkpoint as its parent. The verified local production artifact uses build ID `JFm0PBBpSnfKlQZ4ONVNy`.

## Reproduce the local verification

Use the environment isolation and loopback settings from the Wave 1 recovery notes. Set `SXIE_NATIVE_BINDING` to the absolute release addon path and optionally `SXIE_WAVE1_BASELINE_BINDING` to the saved Wave 1 artifact for paired results.

```powershell
node --expose-gc --import tsx tests/test-sxie-native-parity.ts --benchmark
node --import tsx tests/test-sxie-workflow-performance.ts
node --import tsx tests/test-sxie-performance-bench.ts --tcp --profile --chunks=9600
node tests/test-sxie-postgres-tcp.mjs
node --import tsx tests/test-sxie-retrieval-correctness.ts --tcp
node scripts/sxie-native-artifact.mjs stage <absolute-linux-release-addon>
npm run build
node scripts/sxie-native-artifact.mjs verify-trace
node tests/test-sxie-native-http.mjs --chromium --concurrent
```

The Linux HTTP fixture archive consists of generated Next.js server and static files, the staged native artifact, the lockfile and the fixture scripts. Run the packaged variant with `--packaged --concurrent` on Linux-local storage. The local replay script is under the existing tool root in `downloads/sxie-v31-linux-http.sh`. No hosted environment files are needed.
