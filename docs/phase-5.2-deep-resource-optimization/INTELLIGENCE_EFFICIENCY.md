# Document-local embedding reuse

The existing ingestion step admits one operation and embeds up to 12 chunks concurrently. Identical title and chunk strings now share a successful vector only inside that operation. Copy vectors for separate chunks. Preserve chunk order, lexical fallback, provider accounting and admission. Failed shared requests let each remaining chunk try once. This can add one provider timeout (2.5 s) plus accounting latency on duplicate failures. No persistent cache or cross-tenant reuse.

The synthetic fixture repeats a single character over 8,960 characters, producing 13 chunks with 12 identical eligible inputs. At 1,000 records and concurrency four, the baseline issued 12,000 mock provider calls and 26,000 mock RPCs. The candidate issued 1,000 and 4,000. Both retained 13,000 chunks. A distinct-input fixture still made two calls. This is a high-duplication workload. Production duplicate frequency, real tokens and inference quality remain unmeasured.

Inspect knowledge publication retries, context construction and retrieval ahead of further changes. Do not share execution results across turns, approval decisions, agents or tools.
