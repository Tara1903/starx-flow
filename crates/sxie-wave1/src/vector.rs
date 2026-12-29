//! High-throughput zero-JSON batch cosine similarity Top-K ranking for L2/unnormalized
//! `f32` embedding matrices (little-endian raw bytes from Node `Buffer` / `Float32Array`).
//! Falls back gracefully with explicit validation errors on mismatched dimensions or sizes.

use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct RankedNeighbor {
    pub index: u32,
    pub score: f64,
}

#[inline]
fn decode_f32_le_slice(bytes: &[u8], out: &mut Vec<f32>) -> Result<(), &'static str> {
    if bytes.len() % 4 != 0 {
        return Err("Embedding buffer byte length must be a multiple of 4");
    }
    out.clear();
    out.reserve(bytes.len() / 4);
    for chunk in bytes.chunks_exact(4) {
        out.push(f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]));
    }
    Ok(())
}

/// Computes exact cosine similarity over `row_count` contiguous `dim`-wide f32 rows
/// and returns up to `k` highest-scoring `(index, score)` pairs sorted descending.
/// Handles zero vectors, non-finite values, and unaligned byte slices safely.
pub fn cosine_top_k_bytes(
    matrix_bytes: &[u8],
    query_bytes: &[u8],
    dim: usize,
    k: usize,
) -> Result<Vec<RankedNeighbor>, &'static str> {
    if dim == 0 || dim > 16_384 {
        return Err("Embedding dimension must be between 1 and 16384");
    }
    if k == 0 {
        return Ok(Vec::new());
    }
    if query_bytes.len() != dim * 4 {
        return Err("Query buffer byte length does not match dim * 4");
    }
    let row_bytes = dim * 4;
    if matrix_bytes.len() % row_bytes != 0 {
        return Err("Matrix buffer byte length must be a multiple of dim * 4");
    }
    let row_count = matrix_bytes.len() / row_bytes;
    if row_count == 0 {
        return Ok(Vec::new());
    }
    if row_count > u32::MAX as usize {
        return Err("Matrix row count exceeds u32::MAX");
    }

    let mut query = Vec::with_capacity(dim);
    decode_f32_le_slice(query_bytes, &mut query)?;

    let mut q_norm_sq = 0.0f64;
    for &qv in &query {
        if qv.is_finite() {
            let qd = qv as f64;
            q_norm_sq += qd * qd;
        }
    }
    if q_norm_sq <= 0.0 || !q_norm_sq.is_finite() {
        return Ok(Vec::new());
    }
    let q_norm = q_norm_sq.sqrt();
    let cap = k.min(row_count);
    let mut top: Vec<(u32, f64)> = Vec::with_capacity(cap + 1);

    // Check slice alignment once for fast path when reading little-endian f32 on x86_64
    let aligned_f32 = if cfg!(target_endian = "little") && (matrix_bytes.as_ptr() as usize) % 4 == 0 {
        // Safe because length is checked multiple of 4 and alignment == 4 on little-endian
        Some(unsafe {
            std::slice::from_raw_parts(matrix_bytes.as_ptr() as *const f32, row_count * dim)
        })
    } else {
        None
    };

    let mut scratch = Vec::new();
    for r in 0..row_count {
        let row: &[f32] = if let Some(all) = aligned_f32 {
            &all[r * dim..(r + 1) * dim]
        } else {
            decode_f32_le_slice(&matrix_bytes[r * row_bytes..(r + 1) * row_bytes], &mut scratch)?;
            &scratch
        };

        // 4-lane unrolled f64 accumulation (matches TS f64 precision & avoids f32 overflow >= 1e20)
        let mut dot0 = 0.0f64;
        let mut dot1 = 0.0f64;
        let mut dot2 = 0.0f64;
        let mut dot3 = 0.0f64;
        let mut rn0 = 0.0f64;
        let mut rn1 = 0.0f64;
        let mut rn2 = 0.0f64;
        let mut rn3 = 0.0f64;

        let chunks = dim / 4;
        let base_end = chunks * 4;
        let mut i = 0;
        while i < base_end {
            let a0 = row[i] as f64;
            let a1 = row[i + 1] as f64;
            let a2 = row[i + 2] as f64;
            let a3 = row[i + 3] as f64;
            let b0 = query[i] as f64;
            let b1 = query[i + 1] as f64;
            let b2 = query[i + 2] as f64;
            let b3 = query[i + 3] as f64;
            dot0 += a0 * b0;
            dot1 += a1 * b1;
            dot2 += a2 * b2;
            dot3 += a3 * b3;
            rn0 += a0 * a0;
            rn1 += a1 * a1;
            rn2 += a2 * a2;
            rn3 += a3 * a3;
            i += 4;
        }
        let mut dot = (dot0 + dot1) + (dot2 + dot3);
        let mut r_norm_sq = (rn0 + rn1) + (rn2 + rn3);
        while i < dim {
            let a = row[i] as f64;
            let b = query[i] as f64;
            dot += a * b;
            r_norm_sq += a * a;
            i += 1;
        }

        let score = if r_norm_sq > 0.0 && r_norm_sq.is_finite() && dot.is_finite() {
            dot / (r_norm_sq.sqrt() * q_norm)
        } else {
            0.0
        };

        if top.len() < cap || score > top[top.len() - 1].1 {
            let mut pos = top.len();
            while pos > 0 && score > top[pos - 1].1 {
                pos -= 1;
            }
            top.insert(pos, (r as u32, score));
            if top.len() > cap {
                top.pop();
            }
        }
    }

    Ok(top
        .into_iter()
        .map(|(index, score)| RankedNeighbor { index, score })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn to_bytes(vals: &[f32]) -> Vec<u8> {
        vals.iter().flat_map(|v| v.to_le_bytes()).collect()
    }

    #[test]
    fn ranks_exact_cosine_neighbors_and_handles_zero_vectors() {
        let m = to_bytes(&[
            1.0, 0.0, 0.0, 0.0, // row 0: exact match
            0.0, 0.0, 0.0, 0.0, // row 1: zero vector
            0.7, 0.7, 0.0, 0.0, // row 2: ~0.707
            -1.0, 0.0, 0.0, 0.0, // row 3: opposite
        ]);
        let q = to_bytes(&[1.0, 0.0, 0.0, 0.0]);
        let res = cosine_top_k_bytes(&m, &q, 4, 2).expect("cosine top k");
        assert_eq!(res.len(), 2);
        assert_eq!(res[0].index, 0);
        assert!((res[0].score - 1.0).abs() < 1e-6);
        assert_eq!(res[1].index, 2);
        assert!((res[1].score - 0.7071067).abs() < 1e-5);
    }

    #[test]
    fn rejects_mismatched_dimensions() {
        assert!(cosine_top_k_bytes(&[0u8; 16], &[0u8; 12], 4, 2).is_err());
        assert!(cosine_top_k_bytes(&[0u8; 15], &[0u8; 16], 4, 2).is_err());
    }
}
