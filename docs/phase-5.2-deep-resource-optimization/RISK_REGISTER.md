# Risk register

| Risk | Severity | Treatment |
|---|---|---|
| Unattributed disk consumption | High operational risk | Hold release and seek provider attribution |
| Stale inbox result after scope change | High potential impact | Verify Phase 6 cancellation and revocation under integration |
| Observer materialization | Medium | Routine counters only, isolate occasional inventory |
| Delayed duplicate failure | Medium | Retain bounded retries and measure failure latency |
| Incomplete extension counters | Medium | Request supported guidance, preserve receipts |
| Missing project metrics | Medium | Obtain time-aligned provider series |
| Synthetic workload bias | Medium | Validate real duplication frequency and comparable workloads |

The incident and cross-branch integration remain release blockers. Severity reflects exposure and uncertainty. No confirmed critical or high security defect was found in the reviewed change.
