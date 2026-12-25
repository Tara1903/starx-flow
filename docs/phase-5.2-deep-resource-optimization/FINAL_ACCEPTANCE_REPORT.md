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
