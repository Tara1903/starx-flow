# Hosted verification plan

Vercel production deployment metadata and Supabase catalog metadata were inspected read-only. No isolated preview scope was identified in the environment inventory. Linux-local and Windows Next.js startup are separate from actual Vercel function verification.

Use the existing project only with a protected, independently confirmed zero-cost preview and an isolated synthetic database. Bind its public and server Supabase configuration explicitly, since the application has a production public fallback. Use sandbox or mock providers. Omit sender, signing and live payment credentials. Before running authenticated preview smoke tests, confirm no public production alias, live queue, automatic cron, or webhook registration points to the preview.

Verify the exact candidate artifact, Node runtime, TypeScript default, route startup, scoped auth, database grant parity, Edge contract metadata, booking and contact fixtures, no secret in the browser bundle, and controlled teardown. Review names and target scopes without obtaining decrypted production values. [Vercel environments](https://vercel.com/docs/deployments/environments)
