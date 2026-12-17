# Native optimization report

The Windows isolated Wave 1 fact kernel took 7.262 ms p50. Input JSON parsing took 0.026 ms and output serialization 0.308 ms. The kernel profile identified the price and refund regex scans plus repeated normalization and output construction. Compiled regexes were already cached. The first allocation and normalization pass measured 6.101 ms kernel p50. The final implementation also reuses capture locations, checks ASCII markers before expensive scans and uses an equivalent ASCII dollar-price pattern. Unicode lines retain the full currency pattern.

Each paired file includes 250 warm iterations with identical payloads and compares the TypeScript reference, Wave 1 release addon and optimized release addon in one process. The table reports the median of three independent release-process summaries for the 27,894-byte fact workload.

| Platform | TypeScript p50 / ops per second | Wave 1 Rust p50 / ops per second | Optimized Rust p50 / ops per second |
|---|---:|---:|---:|
| Windows | 2.35 ms / 344 | 6.79 ms / 137 | 4.98 ms / 185 |
| Linux | 1.92 ms / 447 | 4.92 ms / 188 | 4.04 ms / 229 |

On Windows the paired median CPU cost fell from 7,188 to 5,312 microseconds per optimized call, compared with 3,248 for TypeScript. On Linux it fell from 5,341 to 4,366 microseconds, compared with 2,747 for TypeScript. The raw data includes p95, p99, cold addon initialization and process memory deltas. One Windows thin-LTO and single-codegen-unit build reduced the binary from 3,589,632 to 3,328,512 bytes. On that run p50 was 3.52 ms optimized, 5.97 ms Wave 1 and 2.27 ms TypeScript. The comparison lacked repeats for both build variants under equivalent load, so the default profile remains in use.

Reusing the existing JSON boundary keeps older local artifacts compatible. The measured echo and parsing costs were too small to justify adding a second binding format. Node-level process memory deltas are noisy and cannot establish an isolated 40% native memory improvement. [Windows paired data](evidence/paired-windows-1.jsonl) · [Linux paired data](evidence/paired-linux-1.jsonl) · [Thin-LTO data](evidence/paired-windows-thin-lto.jsonl)

The production build ran three independent HTTP runs per OS with 50 sequential requests and 48 requests at four clients per mode. Native throughput was 43.5–95.8 requests/s on Windows against 71.8–129.9 for TypeScript. Linux was 92.6–107.8 requests/s native and 75.6–105.0 TypeScript, with the advantage changing direction. Windows peak process RSS was 175.0–180.2 MiB native and 171.1–178.4 MiB TypeScript. Linux peak RSS was 197.5–198.7 MiB native and 194.0–195.9 MiB TypeScript. Linux event-loop delay p99 was 36.7–49.1 ms native and 21.4–36.7 ms TypeScript. Process counters include Node and startup. Cold first response includes Next.js startup and fixture scheduling. These samples show neither a repeatable end-to-end win nor a 40% resource reduction. [Windows HTTP](evidence/http-windows-final.jsonl) · [Linux HTTP](evidence/http-linux-final.jsonl)
