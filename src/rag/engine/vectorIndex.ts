/**
 * Pure vector index operations: L2 normalization, batch concatenation,
 * and bounded min-heap top-k dot product search.
 */

import type { RagVectorBatch } from '../types.ts'

export interface VectorShard {
  documentId: string
  dims: number
  count: number
  data: Float32Array
  ordinalBase: 0
}

export interface VectorHit {
  ordinal: number
  score: number
}

export function l2Normalize(vec: Float32Array): Float32Array {
  let sumSq = 0
  for (let i = 0; i < vec.length; i++) {
    sumSq += vec[i] * vec[i]
  }
  const norm = Math.sqrt(sumSq)
  const out = new Float32Array(vec.length)
  if (norm === 0) return out
  const inv = 1 / norm
  for (let i = 0; i < vec.length; i++) {
    out[i] = vec[i] * inv
  }
  return out
}

export function concatVectorBatches(
  documentId: string,
  batches: RagVectorBatch[],
  dims: number,
): VectorShard {
  const sorted = [...batches].sort((a, b) => a.batchIndex - b.batchIndex)
  let totalCount = 0
  for (const b of sorted) {
    totalCount += b.count
  }

  const data = new Float32Array(totalCount * dims)
  let offset = 0
  for (const b of sorted) {
    const view = new Float32Array(b.vectors)
    data.set(view.subarray(0, b.count * dims), offset)
    offset += b.count * dims
  }

  return {
    documentId,
    dims,
    count: totalCount,
    data,
    ordinalBase: 0,
  }
}

/**
 * Exact dot-product top-k search using a bounded min-heap of size k.
 * Assumes vectors are L2-normalized.
 */
export function topK(
  shard: VectorShard,
  query: Float32Array,
  k: number,
  allow?: (ordinal: number) => boolean,
): VectorHit[] {
  if (k <= 0 || shard.count === 0 || query.length !== shard.dims) {
    return []
  }

  const { dims, count, data } = shard
  const heap: VectorHit[] = []

  const siftUp = (idx: number) => {
    while (idx > 0) {
      const parent = (idx - 1) >> 1
      if (heap[parent].score <= heap[idx].score) break
      const tmp = heap[parent]
      heap[parent] = heap[idx]
      heap[idx] = tmp
      idx = parent
    }
  }

  const siftDown = (idx: number) => {
    const len = heap.length
    while (true) {
      const left = idx * 2 + 1
      const right = left + 1
      let smallest = idx
      if (left < len && heap[left].score < heap[smallest].score) smallest = left
      if (right < len && heap[right].score < heap[smallest].score) smallest = right
      if (smallest === idx) break
      const tmp = heap[idx]
      heap[idx] = heap[smallest]
      heap[smallest] = tmp
      idx = smallest
    }
  }

  for (let ordinal = 0; ordinal < count; ordinal++) {
    if (allow && !allow(ordinal)) continue

    const base = ordinal * dims
    let dot = 0
    for (let d = 0; d < dims; d++) {
      dot += data[base + d] * query[d]
    }

    if (heap.length < k) {
      heap.push({ ordinal, score: dot })
      siftUp(heap.length - 1)
    } else if (dot > heap[0].score) {
      heap[0] = { ordinal, score: dot }
      siftDown(0)
    }
  }

  return heap.sort((a, b) => b.score - a.score || a.ordinal - b.ordinal)
}
