# Staging migration and recovery

Use the isolated projects from [Owner action required](OWNER-ACTION-REQUIRED.md). Record the release SHA, project identifiers, last known good app deployment, database backup identifier, migration version, and operator. Keep credentials and identifying fixture data in the environment secret store.

## Before the migration

1. Verify the SHA with `git rev-parse HEAD`. In a clean checkout run `npm ci`, `npm run lint`, `npm run test:seo`, `npm run test:integrity`, `npm run build` and `node tests/test-migration-replay.mjs`. Install the locked Chromium version before running `npm run test:user-behavior`.
2. Confirm with the owner that the staging database is disposable or recoverable. Record the available backup timestamp and verify restoration into a separate approved project. Compare critical table counts and test tenant access on the restored project.
3. Run the following read-only query on the approved staging database. It reports workspace conflict counts without returning appointment details. Resolve overlapping rows before applying the exclusion constraint. Preserve the owner-approved reconciliation record.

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

4. Compare the approved target against the CLI output before applying. Use an isolated CLI checkout or explicit staging database connection.

   ```sh
   supabase migration list --remote="$STARX_STAGING_DB_URL"
   supabase db push --dry-run --remote="$STARX_STAGING_DB_URL"
   ```

   Run `supabase db push --remote="$STARX_STAGING_DB_URL"` only after the staging write is authorized, the backup is verified, and the migration list matches the expected changes. Run the staging journey after migration. [Supabase CLI](https://supabase.com/docs/reference/cli/supabase-db-push) · [Staging journey](STAGING-JOURNEY.md)

## If staging fails

- Capture the failing SHA, migration number, safe error category and affected workflow. Restrict access to any diagnostic containing provider or customer data.
- For an app regression with a compatible schema, return traffic to the last known good deployment after checking it against the migrated database. Confirm health, sign-in and critical writes before restoring traffic.
- For an incompatible schema or data failure, pause writes and scheduled work in the affected staging environment, restore the approved backup into a separate project and validate it before repointing the application. Reconcile writes between the backup and the incident with the owner.
- Compare outbound message and payment receipts with provider records before replaying any job. Preserve ambiguous dispatches for review.

The production counterpart needs explicit approval, a named operator, a verified backup, a tested recovery path and a candidate that satisfies all [production release gates](RELEASE-GATES.md).
