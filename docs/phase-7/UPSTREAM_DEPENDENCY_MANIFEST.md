# Upstream Dependency & Integration Manifest

| Source | Branch | Commit SHA | Status | Reconciled in Phase 7? |
|---|---|---|---|---|
| Live Production (`origin/main`) | `main` | `0058e549035d4c0c5f3b8f7c0bd27b8030fe59b1` | Production (`hnd1`, ledger `80`) | Ancestor of `9f1aadc` |
| Frozen Phase 5.2.1 | `feat/phase-5.2-deep-resource-optimization` | `1103c2f` | Frozen | Ancestor of `9f1aadc` |
| Frozen Phase 6 docs/RC | `feat/phase-6-customer-experience` | `5e86bec` | Frozen | Ancestor of `9f1aadc` |
| Frozen Phase 5.2.2 + Phase 6 integration | `feat/phase-5.2-phase-6-integration` | `45621288d66a80410d5a14bdfdaa3bdffa14e48a` | Frozen | Ancestor of `9f1aadc` |
| Phase 5.3 + 5.2/6 Closure (Base) | `feat/phase-5.3-disk-io-efficiency` | **`9f1aadc592efb6b0af9498e040a8841b8be266b6`** | **Approved D-701 Base** | **Base commit** |
| Phase 7 M00 Planning | `feat/phase-7-native-kmp` | `466107b1b4494264a18ea141bde63a69b6852789` | Approved w/ conditions | Current branch |

- No unrelated worktree will be modified.
- No production merge, push, migration apply, or deploy without separate explicit owner authorization.
