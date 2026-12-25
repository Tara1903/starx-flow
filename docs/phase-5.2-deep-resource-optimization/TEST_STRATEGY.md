# Verification

The isolated worktree contained four environment examples and no live environment file. Tests used the repository environment guard and synthetic loopback fixtures. See evidence/verification.json for individual exit codes. npm ci, lint, SEO, integrity, security, schema, build and post-build SEO passed. The final lint and secret scan passed on the code candidate. All 44 workflow commands passed locally on Windows with Node 26.4.0. Hosted CI and the combined Phase 6 build remain open.

The first Connect and Workforce replay rejected 120 files against a stale 117-file allowlist. Updated the count and names and verified the six SHA-256 digests on LF-normalized sources. Both passed. The first context run lacked the required loopback URL. The corrected fixture passed. The initial workflow benchmark used a placeholder URL and experienced multi-second delays. The explicit loopback fixture passed all three modes with 32 synthetic provider calls per mode. A duplicate launch encountered a locked log file. Use the separate successful run.

The first TCP test found no listening service. Reusing the gate cluster introduced a role collision. A fresh isolated cluster then exposed a missing entitlement endpoint in the HTTP fixture. Routing it through the actual database RPC restored the expected committed workflow outcome and all subsequent tests passed. The temporary cluster was stopped.

The PGlite retrieval benchmark used 9,600 synthetic chunks and reported zero errors. PostgreSQL 17.12 profiles used 0, 1, 10, 100 and 1,000 workspace records with 50 rapid idle and rotation queries each. All showed zero temporary writes. The 1,000-record gate p95 was 0.235 ms. Use the raw samples and plans for interpretation. The embedding benchmark used at most four concurrent operations. Timing, CPU and RSS reflect local sequential runs and warm-up effects. No hosted capacity is inferred.

Full local workflow replay initially failed during esbuild installation because a relative Node preload path resolved inside node_modules. This invalidated the downstream run. A clean npm ci with no preload and only example environment files installed 201 packages. Staged secret scanning passed. The host session restarted during lint. The resumed run passed from lint through post-build SEO. The complete 44-command list and exit codes were checked against check.yml.

## Phase 5.2.1 verification

All 44 local workflow commands passed, including npm ci, secret scan, TypeScript, lint, security, integrity, SEO, schema, 120-migration replay, production-mode build and post-build SEO. The ordered exit-code list matches check.yml. Supplemental tests passed on the 17.12 loopback cluster and the embedding fixture. The first timeout mock exited with an unsettled await because Node unrefs AbortSignal.timeout. A bounded guard and explicit abort assertion fixed the harness. The rerun confirmed one attempt and actual cancellation. See evidence/phase521-verification.json.
