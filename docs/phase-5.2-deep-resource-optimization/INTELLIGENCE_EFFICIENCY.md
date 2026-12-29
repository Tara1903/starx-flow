# Document-local embedding reuse

The existing ingestion step admits one operation and embeds up to 12 chunks concurrently. Identical title and chunk strings now share a successful vector only inside that operation. Copy vectors for separate chunks. Preserve chunk order, lexical fallback, provider accounting and admission. Failed shared requests let each remaining chunk try once. This can add one provider timeout (2.5 s) plus accounting latency on duplicate failures. No persistent cache or cross-tenant reuse.

The synthetic fixture repeats a single character over 8,960 characters, producing 13 chunks with 12 identical eligible inputs. At 1,000 records and concurrency four, the baseline issued 12,000 mock provider calls and 26,000 mock RPCs. The candidate issued 1,000 and 4,000. Both retained 13,000 chunks. A distinct-input fixture still made two calls. This is a high-duplication workload. Production duplicate frequency, real tokens and inference quality remain unmeasured.

Inspect knowledge publication retries, context construction and retrieval ahead of further changes. Do not share execution results across turns, approval decisions, agents or tools.

## Phase 5.2.1 candidate

One provider attempt per exact title and normalized chunk within an admitted document. The failed group now stays lexical instead of issuing a second wave. This removes the additional 2.5-second timeout and avoids replaying uncertain requests. The real abort signal fired in the mock after roughly 2.5 seconds with one attempt. A mixed failure preserved distinct successful vectors and returned the affected content for an exact lexical query. A transient failure can reduce semantic recall across all duplicate chunks. Measure actual recall before release.

| Eligible chunks | Duplicates | Calls | Accounting RPCs | Call reduction |
|---:|---:|---:|---:|---:|
| 10 | 0 | 10 | 22 | 0% |
| 10 | 1 | 9 | 20 | 10% |
| 12 | 3 | 9 | 20 | 25% |
| 12 | 6 | 6 | 14 | 50% |
| 10 | 9 | 1 | 4 | 90% |
| 12 | 11 | 1 | 4 | 91.67% |

The real splitter preserved 120-character overlaps and 800-character chunks. Mock assertions checked model identity, 768 dimensions, exact request text, actor, workspace, operation and attempt identifiers, admission denial and settlement. The baseline is one request per eligible chunk with two accounting calls per provider request plus admission and settlement. Fully repeated means one unique input. These are synthetic controlled ratios. A 0–25% duplicate rate yields 0–25% fewer requests. The production distribution is unknown.

Four additional synthetic prose fixtures exercised sentence/paragraph splitting, repeated boilerplate and CRLF normalization. The handbook, FAQ and mixed-language document each required all 12 calls. A repeated policy required eight, saving 33.3%. All eligible vectors were present, with deterministic input-dependent mock values. Repeated paragraphs frequently cut across different chunk boundaries. These four examples support a 0–33.3% range for the tested prose only. No production prevalence or model-quality inference is justified.
