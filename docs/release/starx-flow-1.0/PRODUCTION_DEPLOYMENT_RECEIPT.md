# Production deployment receipt

Owner authorized direct production deployment and waived additional staging, project creation and backup creation. These waived checks were not verified by this deployment.

- Candidate source and pushed main: 8f9e0599e8095be2c04ccb88af5c951ad2b55b4e.
- Prior production source: cfac2059efc1db6e0052ca272bb5e06902153918.
- Prior canonical deployment: dpl_GcBjZoaBv2frUAtXqURZEK5nBQuu.
- Candidate Vercel production deployment: dpl_6YXRnUtp7WPkSpzrZXu4WHFEJkYy, Ready.
- GitHub CI Check 50273017173 succeeded.
- Database: all 12 checksum-verified forward migrations applied successfully. The migration ledger increased from 34 to 46. Knowledge document and chunk counts remained at 3 each. The outbox and action ledger exist.
- Supabase Edge Function source has no changes between previous main and candidate. Existing five deployed functions were left in place.
- Production Vercel environment metadata lists no native-mode override, so the candidate retains its TypeScript default.
- Authenticated Vercel access to the candidate returned 200 for home, pricing, health and login; protected conversation, workflow, knowledge, agents and jobs endpoints returned 401 anonymously. The motion prototype returned 404 and the cursor study returned its restricted production page.
- A read-only database snapshot showed zero waiting locks and zero outbox dead-letter rows. The Vercel candidate error-log query returned zero records in its observed 30-minute window.

The canonical domain starx-flow.runs-on.dev still resolves to the previous deployment. The CLI alias assignment failed with 'You don't have access to the domain starx-flow.runs-on.dev' under the connected Vercel account. The candidate deployment is protected by Vercel authentication. The domain administrator must assign the canonical alias to the candidate or grant domain access.

No approved synthetic production account/workspace has been identified. Authenticated dashboard, inbox, CRM, knowledge, AI workforce, automation, billing, live provider and worker execution have not been verified in production. Public health measurements do not establish end-to-end application latency. Do not report these gates as passed. Monitor and recover using the retained prior deployment and the rollback plan; the additive database changes remain present after an application rollback.
