# Engineering verdict

Hold release. The incident remains open. The recovered 30.42-hour window produced 8.87 GB in 3,079 files. Directly observed temporary files continued after the baseline, including an interval without dispatches. The old observer can spill. The dominant source remains unidentified. See ROOT_CAUSE_ANALYSIS.md and SUPPORT_REQUEST.md.

| Metric | Baseline | Candidate | Reduction | Scope |
|---|---:|---:|---:|---|
| Temporary blocks | 2,570 | 0 | 2,570 (100%) | Ten local routine snapshots, reduced output |
| Temporary blocks | 2,570 | 235 | 2,335 (90.86%) | Ten routine samples plus one inventory |
| Provider calls | 12,000 | 1,000 | 11,000 (91.67%) | Identical mock document inputs |
| Accounting RPCs | 26,000 | 4,000 | 22,000 (84.62%) | Same 1,000-record workload |
| Chunks | 13,000 | 13,000 | 0 | Same workload, all outputs preserved |
| Physical IO | Unknown | Unknown | Unknown | Provider metrics required |

The first two comparisons measure the observer. The next three measure synthetic ingestion. Neither establishes production savings. Local code and runtime acceptance remain partial. Production observation is owner-gated. Provider acceptance is blocked. No new migration or configuration requirement. See RELEASE_RUNBOOK.md for the approval package and TEST_STRATEGY.md for the repair history.

All 44 workflow commands passed locally, including the build and post-build SEO. Weighted local implementation acceptance is 7.25/10 and runtime acceptance is 6.25/10. See ACCEPTANCE_MATRIX.md for the scoring basis.

## Phase 5.2.1 — release hold

Production temporary IO continued at 6.648 GiB/day over 16 hours, 57 minutes and 5 seconds. A second short window normalized to 8.146 GiB/day. The local accounting experiments demonstrated gaps following failures, cancellation and held cursors. A successful nested RPC did not reproduce the gap. The production source remains unknown.

The runtime now bounds a failed shared embedding to one attempt per input. Exact lexical recovery passed, but semantic recall remains uncertain. Four synthetic prose cases saved 0–33.3% of calls. The 93.21% scheduler reduction is relative to a one-post-per-tick model, verified against 124 completed receipts and 1,825 successful cron records. Cleanup estimates are logical only. The owner has withheld M18. No release action is recommended.

See SUPPORT_REQUEST.md for the unsent provider request. Phase 6 f217fc0 has no direct overlap with the new RAG files. Candidate 1305691fe38b5afb5e43a569e823ba7af3a514d9. Local scores are 7.95/10 implementation and 6.95/10 runtime. No combined production rating.
