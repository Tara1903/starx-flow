# StarX Connect V1 — Task Tracker (`M00–M26` Hardened)

| Milestone / Pass | Status | Summary |
|---|---|---|
| `M00–M02` Planning | **DONE (`68c59eb`)** | `23` docs, read-only hosted check. |
| `M03–M25` Implementation | **DONE (`122f723`)** | OAuth 2.1, stateless MCP, `51` tools, SDK, plugins, UIs, docs (`9.0/10`). |
| `M26` Hardening Pass | **DONE (this commit)** | Strict MCP SDK schema, discovery `503` consistency, bounded `v1 → v2` web chat transition, `marketplace.json` tracking (`34/34`), SDK `.tgz` live install test, exact `117` migration SHA-256 lock, live PGlite HTTP OAuth/MCP/`S1`–`S10`/auth-UI/perf/kill-switch verification (`9.3/10`). |
| `M26` Release Gate | **STOPPED** | Awaiting founder authorization + Vercel env vars (`CONNECT_OAUTH_SIGNING_SECRET`, `WEB_CHAT_SESSION_SECRET`, flags `false`). |
| `M27` Production Release & Live Host Tests | **NOT STARTED** | Blocked on founder authorization. |
