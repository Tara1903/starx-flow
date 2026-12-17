import assert from "node:assert/strict";
import { ANDROID_RELEASE, getAndroidDownloadObject } from "../src/lib/androidRelease";

const production = {
  VERCEL_ENV: "production",
  SUPABASE_URL: "http://127.0.0.1:9",
  SUPABASE_SERVICE_ROLE_KEY: "synthetic-download-fixture",
};
const approved = { ...production, STARX_ANDROID_APPROVED_SHA256: ANDROID_RELEASE.sha256 };
assert.equal(getAndroidDownloadObject(production), null);
assert.equal(getAndroidDownloadObject({ ...approved, VERCEL_ENV: "preview" }), null);
assert.equal(getAndroidDownloadObject({ ...approved, STARX_ANDROID_APPROVED_SHA256: "previous-release" }), null);
assert.equal(getAndroidDownloadObject({ ...approved, SUPABASE_SERVICE_ROLE_KEY: "" }), null);
assert.equal(
  getAndroidDownloadObject(approved),
  `android/${ANDROID_RELEASE.sha256}/${ANDROID_RELEASE.filename}`,
);

async function testRoute() {
  Object.assign(process.env, production);
  delete process.env.STARX_ANDROID_APPROVED_SHA256;
  const originalFetch = globalThis.fetch;
  let signingRequests = 0;
  let missing = false;
  globalThis.fetch = async (input) => {
    const address = new URL(input instanceof Request ? input.url : String(input));
    assert.equal(address.origin, production.SUPABASE_URL);
    if (address.pathname === "/rest/v1/android_releases") {
      assert.equal(address.searchParams.get("channel"), "eq.production");
      assert.equal(address.searchParams.get("is_active"), "eq.true");
      return Response.json([{
        version_code: ANDROID_RELEASE.versionCode,
        version_name: ANDROID_RELEASE.version,
        channel: "production",
        approval_status: "approved",
        is_active: true,
        sha256: ANDROID_RELEASE.sha256,
        filename: ANDROID_RELEASE.filename,
      }]);
    }
    signingRequests++;
    assert.equal(address.pathname, `/storage/v1/object/sign/mobile-releases/${getAndroidDownloadObject(approved)}`);
    if (missing) return Response.json({ message: "Object missing" }, { status: 404 });
    return Response.json({ signedURL: "/object/sign/mobile-releases/fixture?token=synthetic" });
  };
  try {
    const { GET } = await import("../src/app/api/downloads/android/route");
    const disabled = await GET();
    assert.equal(disabled.status, 404);
    assert.equal(signingRequests, 0);

    process.env.STARX_ANDROID_APPROVED_SHA256 = ANDROID_RELEASE.sha256;
    const enabled = await GET();
    assert.equal(enabled.status, 302);
    assert.match(enabled.headers.get("location") ?? "", /token=synthetic/);
    assert.match(enabled.headers.get("cache-control") ?? "", /no-store/);
    assert.equal(signingRequests, 1);

    missing = true;
    const unavailable = await GET();
    assert.equal(unavailable.status, 503);
    assert.equal(unavailable.headers.get("location"), null);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

testRoute().then(() => console.log("Android distribution checks passed")).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
