# Recovery and Resume Protocol

1. **Active Workspace:** `c:\Web Apps\starx-flow`
2. **Active Branch:** `feat/backend-final-completion` (branched from `097147a4c742546d5259d983ef48799f9f8803a2`)
3. **Production Baseline:** `8f9e0599e8095be2c04ccb88af5c951ad2b55b4e` on `main` (`https://starx-flow.runs-on.dev/`)
4. **Local Services Required for Testing:**
   - Standalone PostgreSQL `17.12-4` at `127.0.0.1:55437` (`%LOCALAPPDATA%\StarX-SXIE-v3\pgdata`), started if stopped via `pg_ctl -D "%LOCALAPPDATA%\StarX-SXIE-v3\pgdata" start`.
   - Native Wave-1 toolchain under `%LOCALAPPDATA%\StarX-SXIE-v3` (`rustc 1.100.1`, `xwin`, `wsl-linux`).
5. **Resumption Checkpoints:**
   - Phase 0 docs live under `docs/backend-final-completion/`.
   - Current progress & active step recorded in `docs/backend-final-completion/TASK_STATUS.md` and `docs/backend-final-completion/VERIFICATION_EVIDENCE.md`.
   - Never merge into `main` or push hosted DB migrations until Phases 1–14 pass and receipts are recorded.
