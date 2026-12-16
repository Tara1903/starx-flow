# Rollback Plan

If any post-merge or post-deploy verification reveals a defect:

1. **Instant Git Recovery Ref:** `backup/pre-integration-main` points directly to the pre-integration `main` commit (`1429071ea7943ee2b0674dceb148aed33fd9d03f`).
2. **Pre-Integration Local Patch Backups:** Saved at `C:\Users\taras\.gemini\antigravity\brain\32133052-3c69-445b-87f6-80b9dce5f005\scratch\backups\{dest-uncommitted.patch,src-tracked.patch}`.
3. **Production Rollback via Vercel:** Re-promote previous verified `main` deployment (`vercel promote` / rollback in Vercel project `starx-flow`) OR revert the integration merge commit on `main` (`git revert -m 1 <merge-commit>`) cleanly without history rewrite / force-push.
4. **Source Worktree Preservation:** `C:\Web Apps\starx-flow-redesign` (`feat/external-site-redesign`) remains untouched on disk until explicitly retired.
