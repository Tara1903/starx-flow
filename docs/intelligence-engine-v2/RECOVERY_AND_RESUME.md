# Recovery and resume

- Continue in C:/Web Apps/starx-flow-sxie on feat/intelligence-engine-v2. Read TASK_STATUS.md, VERIFICATION_EVIDENCE.md and the intelligenceEngineV2Checkpoint in docs/development/execution-state.json.
- The worktree contains local changes over cfac2059efc1db6e0052ca272bb5e06902153918. Preserve the existing AGENTS.md generated block and the other public website and dashboard worktrees.
- Verify fixtures with node node_modules/tsx/dist/cli.mjs tests/test-sxie-migration-pglite.ts. Replay the full local migration chain with node tests/test-migration-replay.mjs. The focused suite accepts --benchmark and --explain.
- Run package checks using loopback fixture configuration and an allowlisted process environment. The worktree contained only environment templates during verification.
- Transactional upload and publication, prior-version retirement, a knowledge outbox producer and a bounded SQL graph consumer are implemented. Resume with parallel-connection recovery testing, governed conflict resolution, graph and semantic reranking, and the remaining engine phases. The earlier process-local graph, conflict and version prototypes remain outside the customer execution path.
- The hosted database was inspected only through project metadata, the migration ledger and system catalogs. Obtain explicit owner authorization before production apply, promotion, or paid capacity changes.
