import test from 'node:test'
import assert from 'node:assert/strict'
import { fuseRRF } from '../src/rag/engine/fusion.ts'

test('Fusion: RRF k=60 matches hand-computed scores and tie-breaking', () => {
  const fused = fuseRRF(
    [
      {
        kind: 'lexical',
        items: [
          { documentId: 'd1', ordinal: 10 }, // rank 1 -> 1/61
          { documentId: 'd1', ordinal: 20 }, // rank 2 -> 1/62
        ],
      },
      {
        kind: 'vector',
        items: [
          { documentId: 'd1', ordinal: 20, vectorScore: 0.85 }, // rank 1 -> 1/61
          { documentId: 'd1', ordinal: 30, vectorScore: 0.90 }, // rank 2 -> 1/62
        ],
      },
    ],
    60,
  )

  // ordinal 20 appears in both: 1/62 + 1/61
  assert.strictEqual(fused[0].ordinal, 20)
  assert.ok(Math.abs(fused[0].score - (1 / 62 + 1 / 61)) < 1e-12)
  assert.strictEqual(fused[0].lexicalRank, 2)
  assert.strictEqual(fused[0].vectorRank, 1)

  // ordinal 10 (1/61, no vector) vs ordinal 30 (1/62)
  assert.strictEqual(fused[1].ordinal, 10)
  assert.strictEqual(fused[2].ordinal, 30)
})

test('Fusion: multi-document lists combine cleanly', () => {
  const fused = fuseRRF([
    { kind: 'vector', items: [{ documentId: 'bookA', ordinal: 0, vectorScore: 0.8 }] },
    { kind: 'vector', items: [{ documentId: 'bookB', ordinal: 2, vectorScore: 0.9 }] },
  ])

  // Both rank 1 -> equal RRF score -> tie broken by higher vectorScore (bookB)
  assert.strictEqual(fused[0].documentId, 'bookB')
  assert.strictEqual(fused[1].documentId, 'bookA')
})
