# StarX Flow engineering instructions

Run npm ci, npm run lint, npm run test:seo, npm run test:integrity and npm run build before releasing web changes. Use a clean temporary copy or explicitly verified fixtures for tests that load environment files. Use the Gradle wrapper under mobile/ for Android and macOS/Xcode for iOS.

Keep docs/audit/ as the immutable 58cc08a baseline. Use docs/development/execution-state.json as the current checkpoint. Preserve existing user changes and stage only files belonging to the current task.

Bind authorization to the selected workspace and validate server-side effects. Use additive versioned migrations and preserve the existing release-gate denominator. Never use production data or credentials in local tests or published evidence. Release and migration actions targeting production require explicit owner authorization.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
