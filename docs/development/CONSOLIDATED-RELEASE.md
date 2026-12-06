# Consolidated release runbook

The original project directory and its consolidated release branch hold the production-main lineage, finalized Optical Engine design and Android build 3 changes. The Android packages were built from `b3f8227ebed9afa2cdf143d8ea1df2d72e3fc14a` and are held in the ignored `mobile/release/` directory. The later website changes do not require resigning the mobile binaries.

## Validation and promotion

1. Run the repository checks from a clean credential-free source export or verified local fixture. Run lockfile install, lint, SEO, data integrity, Android distribution and browser checks, and the production build. Use only synthetic identities. Leave any production provider tests for their separately authorized assets.
2. Compare migrations and backend routes to the fetched production main. Use the migration replay fixture for compatibility. Run no production migration for a web-only promotion unless a reviewed production catalog check identifies a dependency and the owner separately approves it.
3. Confirm Vercel's project and current production alias in the authenticated deployment console. Save the serving deployment ID and SHA or upload manifest, and confirm it is ready and eligible for rollback. A historical deployment ID alone does not establish the current rollback target.
4. Verify environment variable names and scopes in Vercel. Match Next.js and Node 22 CI, preserve the existing cron and request headers, and keep provider secrets server-side. Leave Android approval unset. For any isolated preview, bind it only to synthetic data and leave live provider credentials and the production alias detached.
5. Verify the exact Android APK on the Galaxy S22. Complete manual authentication for the dedicated synthetic QA user, then verify workspace-scoped writes, notifications and physical-device performance. Record authenticated footage only after sign-in is complete and synthetic records are confirmed.
6. After separate web deployment approval, promote a build tied to the reviewed source revision with Android downloads closed. Check the public surface and existing reviewer access without exercising live messaging assets. If promotion fails, revert the production alias to the confirmed pre-promotion deployment in Vercel.

## Direct Android distribution

- Keep `STARX_ANDROID_APPROVED_SHA256` unset. `/api/downloads/android` returns 404 without matching approval in the Vercel Production environment.
- After separate Android acceptance and approval, provision the private Supabase `mobile-releases` bucket and upload the verified APK at `android/<full-sha256>/StarX-Flow-1.0.0.apk` with the Android package content type. Use the hash-based object name as an immutable version and restrict writes to release operators.
- Independently verify the staged bytes against `mobile/release/SHA256SUMS.txt` and the release signer before setting `STARX_ANDROID_APPROVED_SHA256` in Vercel Production to that exact digest. The server returns short-lived signed links. The `/app` download and QR use the same approval gate.
- Verify the final link, downloaded hash and install, and verify that preview deployments return 404. The QR points to the canonical `/app#download` page so users see the version, compatibility and checksum before downloading. Both store labels stay Coming Soon until listings exist.
- To close access, clear approval and deploy the updated configuration or roll back to the closed deployment. Existing links expire shortly. The private storage object can remain in place.

[Supabase signed downloads](https://supabase.com/docs/reference/javascript/storage-from-createsignedurl) · [Vercel Instant Rollback](https://vercel.com/docs/deployments/instant-rollback)
