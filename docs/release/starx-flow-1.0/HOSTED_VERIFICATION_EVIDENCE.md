# Hosted verification evidence

The canonical checkout is C:/Web Apps/starx-flow on integration/sxie-v3-wave1, with active HEAD 8fd0457 and local verification ref e4ec74d539c4cbbe9bb5036df118532ad37cdb1f. The working tree contains preserved changes.

Authenticated CLI inspection reached the linked Vercel and Supabase projects. Vercel identifies project starx-flow, Node 24.x and production deployment dpl_GcBjZoaBv2frUAtXqURZEK5nBQuu as Ready. The canonical domain resolved to that deployment. Preview environment listing reported no variables. This prevents establishing an isolated synthetic binding from existing configuration.

Supabase CLI identifies linked project iotuxpcqewdzvqzncpad, healthy in ap-northeast-1, PostgreSQL 17.6.1.121. Read-only catalog query found 116 public tables, 381 indexes and no queried SXIE outbox or approval relations. The migration ledger contains 34 versions. [Ledger](evidence/hosted-migration-ledger-cli.json)

GitHub main is cfac2059efc1db6e0052ca272bb5e06902153918. Five recent scheduled job workflow runs succeeded on this SHA. The latest CI Check on that SHA failed at test-android-download.ts. The local candidate has a corrected fixture and passed the local retest. The candidate has no hosted CI run or preview.

The Vercel app connector requested reauthentication, but local CLI authentication provided the listed metadata. The Supabase app connector was unavailable, but the linked CLI provided the listed read-only database evidence. No preview deployment was attempted because an isolated database, preview configuration and provider/scheduler containment are unverified.
