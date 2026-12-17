# Profiling

Wave 1's large-content N-API echo cost was about 0.005 ms on Windows versus 3.202 ms median for the native JSON bridge. Its regex definitions already use LazyLock. Test regex matching, normalization, extraction and output construction in isolation before changing the application protocol.

Capture statement plans for selective and broad SQL terms, server execution and pooled TCP timings. Compare changes on identical rows and verify recall and stable ordering. Treat all prospective improvements as hypotheses until supported by paired runs.

The isolated Windows Wave 1 run measured a 7.262 ms fact kernel, 0.026 ms input JSON parse, 0.308 ms output serialization and 1.371 ms price-regex captures across the 450 lines. Reusing capture slots helped the simpler patterns. Whitespace, slug and duplicate attribute work were reduced before testing the ASCII price pattern. The fixture includes an independent 192-case currency and Unicode expansion.

At 9,600 rows the broad statement joined 9,599 eligible matches, used a sequential scan, hash join and a 25 KiB top-N sort. Server execution was 13.509 ms with 421 shared buffer hits and zero disk reads. Pooled SELECT 1 p95 was 0.733 ms. The server-side broad scan and ranking dominated. [Execution plan and samples](evidence/retrieval-profile-9600.jsonl)
