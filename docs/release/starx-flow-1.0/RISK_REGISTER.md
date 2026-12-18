# Risk register

| Risk | Severity | Response |
|---|---|---|
| Intelligence build promoted before hosted schema is present | Critical | Block promotion until the ordered synthetic upgrade, hosted preflight and separately approved migration succeed |
| Default migration push treats historical divergence as missing schema | Critical | Preserve both ledgers. Only use reviewed forward versions through the approved release procedure |
| DB outage could cause retry of an already executed effect | Critical | Verify durable acknowledgements, stable IDs, receipt matching and cross-process worker behavior |
| Preview points to production providers or data | Critical | Isolate all endpoints, role credentials and scheduler before enabling preview |
| Current Android distribution and older test fixture disagree | High | Verify local approved and unapproved states against documented owner policy and keep live distribution controls |
| Cold 3D path misses customer-facing responsiveness budget | High | Check actual desktop/mobile compositions and frame evidence independently of SQL and Rust results |
| Short fixture pass treated as live workflow acceptance | High | Maintain explicit evidence level in each gate. Use the production alias for read-only observation |
| Historical branch/worktree changes lost | High | Use a temporary Git index from the last verified checkpoint. Preserve live index and unrelated files |
| Stale workflow draft replaces a concurrent user's changes | High | Restore selected-workspace revision fencing, reject stale edits with HTTP 409, and verify that activation uses the displayed authoritative record |
| Concurrent host load interrupts dashboard fixture recovery | Medium | Use a deliberate reconnect test with workspace re-verification and capture a failure distinction. Keep stress and hosted reliability acceptance separate |
| Inbox list or direct access admits same-owner records belonging to another workspace | Critical | Scope the list and record authorization to the selected workspace, retain the personal-only legacy rule, and reject configured read failures. Verify foreign and legacy rows through the API and browser. |
