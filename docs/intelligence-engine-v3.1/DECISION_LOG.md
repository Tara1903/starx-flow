# Decision log

| Decision | Reason |
|---|---|
| Named recovery ref with an isolated Git index | Keep the Wave 1 state recoverable and leave the active branch and user index intact |
| Compare release binaries in independent processes | Reduce warm-up ambiguity and separate old implementation from prospective changes |
| Preserve native fallback and avoid live provider calls | Keep validated local behavior and prevent customer side effects |
| Store encrypted approval snapshots on the reserved action ledger row | Keep validation data and the request in one database commit. Terminal review purges the snapshot |
| Preserve strict-before-broad FTS and full candidate ranking | The broad profile spends its time scanning and ranking almost the entire authorized corpus. The existing GIN path is useful for selective terms |
| Resolve ambiguous message delivery using the stable Inbox message ID | Match an existing durable provider receipt to the authorized action without dispatching again |
