# StarX Flow — Recovery Protocol & Checkpoint Record

## Codex pre-continuation checkpoint, 2026-12-15

Verified ZIP at `C:/Web Apps/StarX_Flow_Independent_Review/StarX_Flow_Flagship_Codex_Recovery_2026-12-15.zip`. It contains 192 changed or untracked source, tests, public assets and project documents, with SHA-256 file hashes, the base commit, branch and full untracked inventory. The ZIP passed CRC verification. The earlier Antigravity archive remains available as a separate baseline.

For recovery, extract the ZIP into a new inspection directory and compare only the listed files against the worktree before selectively restoring anything. The worktree was neither staged nor reset. Generated captures, dependency/build directories and environment files are outside this checkpoint.

**Worktree:** `C:\Web Apps\starx-flow-redesign`  
**Branch:** `feat/external-site-redesign`  
**Base Commit `HEAD`:** `1429071` (`docs(pqc): record Stage C activation and Stage C/legacy impersonation tests`)  
**Pre-Implementation Backup Archive:** `C:\Users\taras\.gemini\antigravity\brain\32133052-3c69-445b-87f6-80b9dce5f005\scratch\pre_flagship_snapshot\worktree_backup.zip` (`8,759` backed-up files including all modified tracked files and untracked redesign/doc files).  
**Git Status & File Inventory Recorded:** `C:\Users\taras\.gemini\antigravity\brain\32133052-3c69-445b-87f6-80b9dce5f005\scratch\pre_flagship_snapshot\git_status.txt` and `snapshot_files.txt`.

## Non-Destructive Rollback Commands
Do **not** execute `git reset --hard`. If recovery to the exact pre-flagship working state is ever required:
```powershell
Expand-Archive -Path 'C:\Users\taras\.gemini\antigravity\brain\32133052-3c69-445b-87f6-80b9dce5f005\scratch\pre_flagship_snapshot\worktree_backup.zip' -DestinationPath 'C:\Web Apps\starx-flow-redesign' -Force
```
And remove any newly introduced files under `src/lib/flagship/`, `src/components/flagship/`, or newly created blueprint files recorded in `PROGRESS.md` that were absent from `snapshot_files.txt`.

## Resume Checklist Across Sessions
1. Verify working directory is `C:\Web Apps\starx-flow-redesign` (`git branch --show-current` -> `feat/external-site-redesign`).
2. Read `docs/flagship-experience/PROGRESS.md` and `VERIFICATION.md`.
3. Rebuild (`npm run build`) cleanly before running verification or previewing on `http://localhost:3100/`.

## Continue the production verification

The StarX Flow source is still on the authorized local branch. Use the fixture-only wrapper to run `node scripts/motion-v2-local.mjs start 3100` from the redesign root after building. Run `node scripts/verify-flagship-experience.mjs` against the production server. Run `node scripts/record-flagship-experience.mjs --profile` and then `node scripts/record-flagship-experience.mjs`; the latter needs FFmpeg on PATH. Browser evidence belongs under `docs/flagship-experience/evidence/`. The previous Motion V2/V3 files describe earlier implementations.
