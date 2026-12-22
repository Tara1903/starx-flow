# StarX Connect V1 — Task Tracker (`M00–M26`)

| Milestone | Status | Summary |
|---|---|---|
| `M00–M02` Planning & Audit | **DONE (`68c59eb`)** | `23` docs, read-only hosted check, `D-C01`–`D-C06` approved. |
| `M03–M05` DB Migrations & Contracts | **DONE** | `3` additive migrations (`20261223010000`–`030000`), `11/11` RLS, `0` anon/auth grants, `3` default-`false` flags, `117/117` PGlite replay. |
| `M06–M10` OAuth 2.1 AS & Client Registry | **DONE** | Dedicated secret fail-closed, PKCE `S256`, RFC 8707, CIMD SSRF guard, strict DCR, consent UI, 15m AT / rotating 30d RT reuse revocation. |
| `M11–M14` Stateless MCP & 51-Tool Catalog | **DONE** | `@modelcontextprotocol/sdk@1.32.3`, `listChanged: false`, `51` real tools, `19` scopes, `11` `ui://` widgets, `4` prompts, gateway integration. |
| `M15–M17` Dev API, SDK & OpenAPI | **DONE** | `/api/developer/v1/[...slug]`, `packages/developer-sdk` (`tsc` clean, non-retry POST), `contracts/connect-v1.openapi.yaml` & `connect-tools-manifest.v1.jsonl`. |
| `M18–M21` Host Packages, Icons & UIs | **DONE** | `server.json`, OpenAI/Codex, Antigravity (`agy` PASS `0` warnings), Claude (`claude` PASS `0` warnings), VS Code/Cursor/Windsurf, PNG icons, `/oauth/consent`, `/dashboard/connect`, `/command/connect`, `/docs/connect`, `/support`, nav links. |
| `M22–M23` Security Hygiene (`R-01`–`R-15`) | **DONE** | Widget CORS `src/lib/chat/widgetCors.ts` (fixed subdomain bypass + dropped POST/GET header), DB rate limit, `settings/profile` GET fix, `proxy.ts` coverage, `command/connect` auth-before-parse & return-type alignment. |
| `M24–M25` Automated, Build & Playwright Verification | **DONE** | `16/16` unit, `7/7` DB, `40/40` security, `10/10` integrity, `28/28` SEO (`540` artifacts), Workforce/Autopilot/replay green, `319`-route build, `22/22` Playwright renders (`0` overflow, `0` errors), warm p95 `19–26ms`. |
| `M26` Pre-Release Gate | **STOPPED** | Awaiting founder authorization for hosted migration, Vercel env vars, merge/deploy, `/api/mcp` activation, and `M27` live-host verification. |
| `M27` Controlled Production Release & Live Host Tests | **NOT STARTED** | Blocked on `M26` founder authorization. |
