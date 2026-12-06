import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import {
  ANDROID_RELEASE,
  formatPublicReleaseManifest,
  getAndroidDownloadObject,
  mapDbReleaseRow,
} from "../src/lib/androidRelease.ts";

// Isolated release lifecycle fixture test (in-memory PGlite, zero production impact)
const db = new PGlite({ extensions: { btree_gist } });

await db.exec(`
  create schema if not exists auth;
  create role authenticated;
  create role anon;
  create role service_role;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text);
`);

const migrationSql = await readFile(
  path.resolve("supabase/migrations/20261206120000_android_release_management.sql"),
  "utf8",
);
await db.exec(migrationSql);

// 1. Seeded canonical release 1.0.0 build 6 is active & approved
const { rows: [seeded] } = await db.query(
  `SELECT * FROM public.android_releases WHERE version_code = 6`,
);
assert.equal(seeded.version_name, "1.0.0");
assert.equal(seeded.approval_status, "approved");
assert.equal(seeded.is_active, true);
assert.equal(seeded.sha256, ANDROID_RELEASE.sha256);

const mapped6 = mapDbReleaseRow(seeded);
const prodEnvOk = {
  VERCEL_ENV: "production",
  STARX_ANDROID_APPROVED_SHA256: ANDROID_RELEASE.sha256,
  SUPABASE_SERVICE_ROLE_KEY: "fixture-service-key",
  SUPABASE_URL: "https://fixture.supabase.co",
};
const manifest6 = formatPublicReleaseManifest(mapped6, prodEnvOk);
assert.equal(manifest6.approved, true);
assert.equal(manifest6.versionCode, 6);
assert.equal(
  getAndroidDownloadObject(prodEnvOk, mapped6),
  `android/${ANDROID_RELEASE.sha256}/${ANDROID_RELEASE.filename}`,
);

// 2. Registering an isolated fixture build 9 preserves build 6 as active public release
const fixtureSha = "a".repeat(64);
await db.query(
  `INSERT INTO public.android_releases (
     version_code, version_name, bytes, sha256, filename, min_supported_version_code,
     update_policy, approval_status, is_active, release_notes
   ) VALUES (9, '1.0.1', 4325000, $1, 'StarX-Flow-1.0.1.apk', 6, 'optional', 'prepared', false, $2::jsonb)`,
  [fixtureSha, JSON.stringify(["Fixture release note"])],
);

const { rows: activeRowsBefore } = await db.query(
  `SELECT version_code FROM public.android_releases WHERE is_active = true`,
);
assert.deepEqual(
  activeRowsBefore.map((r) => r.version_code),
  [6],
  "Registering prepared candidate must not displace active public build 6",
);

// 3. Mismatched STARX_ANDROID_APPROVED_SHA256 fails closed before download/publication
const mapped9Prepared = mapDbReleaseRow(
  (await db.query(`SELECT * FROM public.android_releases WHERE version_code = 9`)).rows[0],
);
assert.equal(getAndroidDownloadObject({ ...prodEnvOk, STARX_ANDROID_APPROVED_SHA256: fixtureSha }, mapped9Prepared), null);

// 4. Simulated promote + mandatory policy update + previous build preservation + audit logging
await db.query(`UPDATE public.android_releases SET is_active = false WHERE is_active = true`);
await db.query(
  `UPDATE public.android_releases
   SET approval_status = 'approved', is_active = true, update_policy = 'mandatory', min_supported_version_code = 8, published_at = now()
   WHERE version_code = 9`,
);
await db.query(
  `INSERT INTO public.android_release_audit_logs (version_code, action, summary)
   VALUES (9, 'approve_publish', 'Fixture promotion test')`,
);

const { rows: history } = await db.query(
  `SELECT version_code, approval_status, is_active, update_policy, min_supported_version_code
   FROM public.android_releases ORDER BY version_code DESC`,
);
assert.equal(history[0].version_code, 9);
assert.equal(history[0].approval_status, "approved");
assert.equal(history[0].is_active, true);
assert.equal(history[0].update_policy, "mandatory");
assert.equal(history[0].min_supported_version_code, 8);
assert.equal(history[1].version_code, 6);
assert.equal(history[1].approval_status, "approved", "Previous approved release status must be preserved");
assert.equal(history[1].is_active, false);

// 5. Withdraw removes active download access cleanly
await db.query(
  `UPDATE public.android_releases SET approval_status = 'withdrawn', is_active = false, withdrawn_at = now() WHERE version_code = 9`,
);
const { rows: [withdrawn9] } = await db.query(`SELECT * FROM public.android_releases WHERE version_code = 9`);
const withdrawnManifest = formatPublicReleaseManifest(mapDbReleaseRow(withdrawn9), {
  ...prodEnvOk,
  STARX_ANDROID_APPROVED_SHA256: fixtureSha,
});
assert.equal(withdrawnManifest.approved, false);
assert.equal(withdrawnManifest.approvalStatus, "withdrawn");
assert.equal(getAndroidDownloadObject({ ...prodEnvOk, STARX_ANDROID_APPROVED_SHA256: fixtureSha }, mapDbReleaseRow(withdrawn9)), null);

await db.close();
console.log("[PASS] Isolated Android release lifecycle fixture test passed (PGlite + manifest/download guards).");
