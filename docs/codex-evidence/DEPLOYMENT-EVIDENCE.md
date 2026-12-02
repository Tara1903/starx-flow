# Deployment evidence

On 2 December 2026, Vercel built GitHub `main` and promoted `db152d7`, `19814c7` and `5a2b27f` to the existing production domain. The latest deployment is `dpl_6EovqpGadoKXRPz4TzfmJe1yPM4X`. The recovery deployment is `dpl_AS3xRxiX4g8kGoi2veMFseVaNY3a`. No database change was performed. Production alias and public smoke checks, isolated browser fixtures and provider fixtures are distinct evidence. Hosted tenant journeys and live provider receipts remain open.

The subsequent synchronization deployed GitHub `main` at `187ee15` to Vercel production deployment `dpl_BxMsxMWtvHEfzt2WwLPj3Juf1YR3`. Health and robots returned 200. Unauthenticated cron access returned 401. An encrypted database archive restored successfully with networking disabled before the retention migration ran. Supabase MCP confirmed the new migration, eight historical baseline references and service-role-only retention execution.

[Infrastructure report](../development/phases/PHASE-02-REPORT.md) · [Release check](../development/phases/PHASE-12-REPORT.md)
