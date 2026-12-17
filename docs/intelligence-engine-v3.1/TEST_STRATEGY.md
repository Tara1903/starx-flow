# Verification strategy

Use the existing synthetic fixture guard. Preserve all Wave 1 fixtures. Add deterministic edge and randomized parity cases where meaningful. Independently verify two real PostgreSQL sessions, wrong workspace, corrupted snapshots, timeout, double approval and provider duplicate receipt behavior. Measure concurrency, process CPU and memory separately from cold startup.

Run npm ci, lint, SEO, integrity and production build. Recheck security, migrations, billing, privacy, auth, outbox, Chromium and Android shared Gradle tests. Report iOS unavailable without Xcode.
