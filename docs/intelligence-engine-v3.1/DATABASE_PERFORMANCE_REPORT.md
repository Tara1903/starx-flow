# Database performance report

PostgreSQL 17.12 executed the same 9,600-chunk catalog and correctness assertions via independent localhost TCP sessions. A synthetic broad term matched 9,599 rows. Its server plan used a cached sequential scan, hash join and top-N heapsort occupying 25 KiB. The inner broad customer statement took 13.509 ms and the staff function took 15.447 ms. SELECT 1 over the reused local connection was 0.733 ms p95. The broad lookup spends more time scanning and ranking rows than crossing loopback.

| Synthetic chunks | Staff p95 | Customer p95 | Legacy p95 |
|---|---:|---:|---:|
| 100 | 2.372 ms | 2.325 ms | 1.311 ms |
| 1,000 | 3.780 ms | 4.824 ms | 3.572 ms |
| 9,600 | 19.857 ms | 22.805 ms | 18.455 ms |
| 50,000 | 169.257 ms | 165.783 ms | 134.290 ms |

The 50,000-row fixture needed a longer seeding deadline and ran alongside other local work. Three independent 9,600-row baseline runs measured staff 22.019–30.170 ms, customer 23.331–32.907 ms and legacy 17.564–27.629 ms p95. A late-payload projection experiment compared equivalent documents, scores and ordering over alternating selective and broad queries. Its p95 was 29.390 ms versus 33.240 ms for eager projection in that sample. The experiment did not establish a production-worthy change. Full-corpus ranking, grants, multilingual behavior and existing SQL remain intact.

The 9/9 retrieval correctness gate passed. The separate 5 ms performance gate failed. The measurements describe a local synthetic catalog and include client scheduling. [9,600-row plan](evidence/retrieval-profile-9600.jsonl) · [50,000-row plan](evidence/retrieval-profile-50000.jsonl) · [Projection experiment](evidence/retrieval-projection-experiment.jsonl)
