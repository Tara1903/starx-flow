# Database recovery rehearsal and release

The owner approved a local Supabase CLI and Docker restore rehearsal for the migration and recovery gate. Restore production data with outbound traffic disabled, then use a separate local instance and synthetic identities for application and provider fixtures. Record the release SHA, backup checksum, migration checksums, and operator. Keep credentials and production records out of published evidence.

## Before the migration

1. Verify the SHA with `git rev-parse HEAD`. In a clean checkout run `npm ci`, `npm run lint`, `npm run test:seo`, `npm run test:integrity`, `npm run build` and `node tests/test-migration-replay.mjs`. Install the locked Chromium version before running `npm run test:user-behavior`.
2. Verify the encrypted production backup checksum and restore into a disposable local database with no external endpoints. Verify application, Auth, mail, Storage metadata, policy, function, extension, and migration ledger recovery. Verify the Storage object inventory and payloads independently.
3. Run the following read-only query on the local recovery database. Resolve overlapping rows before applying the exclusion constraint. Preserve the owner-approved reconciliation record.

```sql
select a.organization_id, count(*) as overlapping_pairs
from public.appointments a
join public.appointments b
  on b.organization_id = a.organization_id and b.id > a.id
 and a.start_time < b.end_time and b.start_time < a.end_time
where a.status in ('scheduled', 'confirmed')
  and b.status in ('scheduled', 'confirmed')
group by a.organization_id
order by overlapping_pairs desc;
```

4. Verify the local connection target and run only the versioned batches in [Supabase reconciliation](../../supabase/reconciliation/README.md). Keep the original migration ledger intact. Validate the [local application journey](STAGING-JOURNEY.md) on synthetic records.

## If the rehearsal fails

- Capture the failing SHA, migration number, safe error category and affected workflow. Restrict access to any diagnostic containing provider or customer data.
- For an app regression with a compatible schema, return traffic to the last known good deployment after checking it against the migrated database. Confirm health, sign-in and critical writes before restoring traffic.
- For an incompatible schema or restore failure, stop the isolated instance and correct the restore or forward migration. Rehearse again in a fresh local database before release.
- Compare outbound message and payment receipts with provider records before replaying any job. Preserve ambiguous dispatches for review.

Production execution is limited to project `iotuxpcqewdzvqzncpad`. Verify the project reference before any SQL. Recheck catalog and data preconditions, validate a fresh backup, and close applicable billing and credential blockers. Execute only the verified reconciliation batches in version order, stop on unexpected results, and verify production with controlled smoke checks. Public history replacement and Vercel promotion have separate approvals. [Release gates](RELEASE-GATES.md)
