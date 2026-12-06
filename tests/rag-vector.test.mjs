import test from 'node:test'
import assert from 'node:assert/strict'
import { l2Normalize, topK } from '../src/rag/engine/vectorIndex.ts'

function seededRandom(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0xffffffff
  }
}

test('Vector Index: l2Normalize produces unit norm', () => {
  const v = l2Normalize(new Float32Array([3, 4, 0]))
  assert.ok(Math.abs(v[0] - 0.6) < 1e-5)
  assert.ok(Math.abs(v[1] - 0.8) < 1e-5)
  const norm = Math.hypot(v[0], v[1], v[2])
  assert.ok(Math.abs(norm - 1) < 1e-5)
})

test('Vector Index: topK matches brute-force sort on seeded random vectors and respects allow filter', () => {
  const rng = seededRandom(42)
  const count = 250
  const dims = 16
  const data = new Float32Array(count * dims)

  for (let i = 0; i < count; i++) {
    const raw = new Float32Array(dims)
    for (let d = 0; d < dims; d++) raw[d] = rng() - 0.5
    const norm = l2Normalize(raw)
    data.set(norm, i * dims)
  }

  const queryRaw = new Float32Array(dims)
  for (let d = 0; d < dims; d++) queryRaw[d] = rng() - 0.5
  const query = l2Normalize(queryRaw)

  const shard = { documentId: 'd1', dims, count, data, ordinalBase: 0 }

  // Full brute-force reference
  const allScores = []
  for (let i = 0; i < count; i++) {
    let dot = 0
    for (let d = 0; d < dims; d++) dot += data[i * dims + d] * query[d]
    allScores.push({ ordinal: i, score: dot })
  }
  allScores.sort((a, b) => b.score - a.score || a.ordinal - b.ordinal)

  const top5 = topK(shard, query, 5)
  assert.deepStrictEqual(
    top5.map((x) => x.ordinal),
    allScores.slice(0, 5).map((x) => x.ordinal),
  )

  // Filtered (even ordinals only)
  const filtered = topK(shard, query, 5, (ord) => ord % 2 === 0)
  const expectedFiltered = allScores.filter((x) => x.ordinal % 2 === 0).slice(0, 5)
  assert.deepStrictEqual(
    filtered.map((x) => x.ordinal),
    expectedFiltered.map((x) => x.ordinal),
  )

  // k > count
  const all = topK(shard, query, 999)
  assert.strictEqual(all.length, count)
})
