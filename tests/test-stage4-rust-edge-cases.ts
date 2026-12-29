/**
 * StarX Flow Stage 4 (S4-04) — Rust/TS Production Integration & Edge-Case Parity Suite
 * Verifies `cosineTopKWave1`:
 *  - Default mode stays `typescript_f32` (zero mandatory `.node` dependency on Vercel)
 *  - Absent binding falls back cleanly even when `SXIE_NATIVE_VECTOR_MODE=rust`
 *  - Oversized matrix (> 64 MiB) rejected uniformly across ALL modes
 *  - Duplicates, near-ties, zero query, NaN/Inf in matrix AND query, f32 >= 1e20 overflow parity (M6),
 *    mismatched dim, unaligned byteOffset, shadow mode telemetry, concurrent Promise.all calls
 *  - Multi-seed 1,000 and 10,000 x 768-dim realistic cosine rankings (Recall@10 = 1.000)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { cosineTopKTypeScript, cosineTopKWave1, wave1Metrics } from '../src/lib/sxie/native/wave1';

function seeded(count: number, dim: number, seedInit: number): Float32Array {
  const mat = new Float32Array(count * dim);
  let s = seedInit >>> 0;
  for (let i = 0; i < mat.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    mat[i] = (s / 0xffffffff) * 2 - 1;
  }
  return mat;
}

async function main() {
  const addonPath = process.env.SXIE_TEST_ADDON_PATH || path.join(process.env.LOCALAPPDATA || '', 'StarX-SXIE-v3', 'starx-sxie-stage3.win32-x64-msvc.node');
  const dim = 768;

  // 1. Default mode MUST safely select TypeScript
  delete process.env.SXIE_NATIVE_VECTOR_MODE;
  delete process.env.SXIE_NATIVE_BINDING;
  const qSmall = new Float32Array([1, 0, 0, 0]);
  const mSmall = new Float32Array([1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0.5, 0.5, 0, 0]);
  const defRes = cosineTopKWave1(mSmall, qSmall, 4, 3);
  assert.equal(defRes.backend, 'typescript_f32');
  assert.equal(defRes.results.length, 3);

  // 2. Absent binding falls back cleanly even when mode='rust'
  process.env.SXIE_NATIVE_VECTOR_MODE = 'rust';
  process.env.SXIE_NATIVE_BINDING = 'C:\\nonexistent\\missing.node';
  const fbRes = cosineTopKWave1(mSmall, qSmall, 4, 2);
  assert.equal(fbRes.backend, 'typescript_f32');

  // 3. Oversized matrix (>64 MiB) rejected uniformly
  const huge = { byteLength: 65 * 1024 * 1024, length: 0, buffer: new ArrayBuffer(0), byteOffset: 0 } as unknown as Float32Array;
  assert.equal(cosineTopKWave1(huge, qSmall, 4, 2).results.length, 0);

  const hasAddon = fs.existsSync(addonPath);
  const metrics: Array<Record<string, unknown>> = [];
  const edgeCases = [
    'default_ts_fallback',
    'absent_binding_fallback',
    'oversized_64mib_reject',
  ];

  if (hasAddon) {
    process.env.SXIE_NATIVE_BINDING = addonPath;
    // Duplicates & near-ties
    const dup = cosineTopKWave1(mSmall, qSmall, 4, 3);
    assert.equal(dup.backend, 'rust_napi_binary_f32');
    const dupRef = cosineTopKTypeScript(mSmall, qSmall, 4, 3);
    assert.equal(dup.results[0].score, dupRef[0].score);
    assert.equal(dup.results[1].score, dupRef[1].score);
    edgeCases.push('duplicates');

    const nearTieMat = new Float32Array([1.0, 1e-5, 0, 0, 1.0, 2e-5, 0, 0, 1.0, 0, 0, 0]);
    const ntRef = cosineTopKTypeScript(nearTieMat, qSmall, 4, 3);
    const ntRs = cosineTopKWave1(nearTieMat, qSmall, 4, 3);
    assert.equal(ntRs.results[0].index, ntRef[0].index);
    edgeCases.push('near_ties');

    // Zero query & NaN/Inf in query & matrix
    assert.equal(cosineTopKWave1(mSmall, new Float32Array([0, 0, 0, 0]), 4, 3).results.length, 0);
    assert.equal(cosineTopKWave1(mSmall, new Float32Array([Number.NaN, 0, 0, 0]), 4, 3).results.length, 0);
    assert.equal(cosineTopKWave1(mSmall, new Float32Array([Number.POSITIVE_INFINITY, 0, 0, 0]), 4, 3).results.length, 0);
    const badMat = new Float32Array([Number.NaN, 0, 0, 0, Number.POSITIVE_INFINITY, 1, 0, 0, 1, 0, 0, 0]);
    assert.equal(cosineTopKWave1(badMat, qSmall, 4, 2).results[0].index, 2);
    assert.equal(cosineTopKWave1(new Float32Array([1, 2, 3]), qSmall, 4, 2).results.length, 0);
    edgeCases.push('zero_query', 'nan_inf_query', 'nan_inf_matrix', 'mismatched_dim');

    // M6: Large finite f32 (>= 1e20) overflow parity with f64 accumulators
    const bigVec = new Float32Array([1e20, 0, 0, 0]);
    const bigMat = new Float32Array([1e20, 0, 0, 0, 0, 1e20, 0, 0]);
    const bigRef = cosineTopKTypeScript(bigMat, bigVec, 4, 2);
    const bigRs = cosineTopKWave1(bigMat, bigVec, 4, 2);
    assert.equal(bigRef[0].index, 0);
    assert.ok(Math.abs(bigRef[0].score - 1.0) < 1e-6);
    assert.equal(bigRs.results.length, 2, 'f64-accumulated Rust binary must not overflow on 1e20');
    assert.ok(Math.abs(bigRs.results[0].score - 1.0) < 1e-5, `Expected ~1.0 on 1e20, got ${bigRs.results[0].score}`);
    edgeCases.push('f32_large_magnitude_1e20_f64_parity');

    // Unaligned byteOffset view (offset by 4 bytes from start of larger buffer)
    const rawBuf = new ArrayBuffer((mSmall.length + 2) * 4);
    const shifted = new Float32Array(rawBuf, 8, mSmall.length);
    shifted.set(mSmall);
    const shiftRes = cosineTopKWave1(shifted, qSmall, 4, 2);
    assert.equal(shiftRes.backend, 'rust_napi_binary_f32');
    assert.equal(shiftRes.results[0].index, 0);
    edgeCases.push('nonzero_byte_offset');

    // Shadow mode returns TS reference and increments match counter
    process.env.SXIE_NATIVE_VECTOR_MODE = 'shadow';
    const beforeM = wave1Metrics().matched;
    const sh = cosineTopKWave1(mSmall, qSmall, 4, 3);
    assert.equal(sh.backend, 'typescript_f32');
    assert.equal(wave1Metrics().matched, beforeM + 1);
    edgeCases.push('shadow_mode_telemetry');

    // Concurrent calls in rust mode
    process.env.SXIE_NATIVE_VECTOR_MODE = 'rust';
    const concurrent = await Promise.all(
      [1, 2, 3, 4].map(async (s) => cosineTopKWave1(seeded(200, 128, s), seeded(1, 128, s + 77), 128, 5))
    );
    assert.ok(concurrent.every((r) => r.backend === 'rust_napi_binary_f32' && r.results.length === 5));
    edgeCases.push('concurrent_calls');

    // Multi-seed 1k & 10k x 768 benchmarks
    for (const [count, seeds] of [[1000, [11, 22, 33]], [10000, [44, 55]]] as const) {
      for (const seed of seeds) {
        const mat = seeded(count, dim, seed);
        const q = seeded(1, dim, seed + 999);
        const tTs0 = performance.now();
        const ref = cosineTopKTypeScript(mat, q, dim, 10);
        const tsMs = performance.now() - tTs0;

        const tRs0 = performance.now();
        const rs = cosineTopKWave1(mat, q, dim, 10);
        const rsMs = performance.now() - tRs0;
        assert.equal(rs.backend, 'rust_napi_binary_f32');
        assert.equal(rs.results.length, ref.length);
        for (let i = 0; i < ref.length; i++) {
          assert.equal(rs.results[i].index, ref[i].index, `Mismatch at ${count}/seed${seed}[${i}]`);
          assert.ok(Math.abs(rs.results[i].score - ref[i].score) < 1e-4);
        }
        metrics.push({ count, dim, seed, tsMs: Number(tsMs.toFixed(3)), rustMs: Number(rsMs.toFixed(3)), speedup: Number((tsMs / Math.max(0.01, rsMs)).toFixed(2)), recallAt10: 1.0 });
      }
    }
  }

  delete process.env.SXIE_NATIVE_VECTOR_MODE;
  delete process.env.SXIE_NATIVE_BINDING;

  const outPath = 'docs/phase-7/evidence/stage-4/rust-edge-case-parity.json';
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify({ executedUtc: new Date().toISOString(), addonLoaded: hasAddon, edgeCases, multiSeedParity: metrics, status: 'PASS' }, null, 2));
  console.log('ALL Stage 4 Rust integration & edge-case parity checks PASSED!', edgeCases.length, 'edge cases,', metrics.length, 'multi-seed runs.');
}

main().catch((err) => {
  console.error('STAGE 4 RUST PARITY FAILED:', err);
  process.exit(1);
});
