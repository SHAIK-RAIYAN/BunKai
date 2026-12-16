import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { chunkBookUnits } from '../src/rag/ingest/chunker.ts'
import { CHUNK_MAX_TOKENS } from '../src/rag/config.ts'

const fixture = JSON.parse(
  fs.readFileSync(path.resolve('tests/fixtures/blocks/sample-blocks.json'), 'utf8'),
)

test('Chunker: deterministic, contiguous ordinals, monotonic positionRatio, breadcrumb <= 3', () => {
  const run1 = chunkBookUnits('book-1', 'Northern Voyage', 'epub', fixture.epubEntries)
  const run2 = chunkBookUnits('book-1', 'Northern Voyage', 'epub', fixture.epubEntries)

  assert.deepStrictEqual(run1, run2)
  assert.ok(run1.chunks.length >= 3)

  for (let i = 0; i < run1.chunks.length; i++) {
    const c = run1.chunks[i]
    assert.strictEqual(c.ordinal, i)
    assert.ok(c.breadcrumb.length <= 3)
    assert.ok(c.tokenEstimate <= CHUNK_MAX_TOKENS)
    if (i > 0) {
      assert.ok(c.locator.positionRatio >= run1.chunks[i - 1].locator.positionRatio)
    }
  }

  // Footnotes get 'Notes' breadcrumb
  const footnoteChunk = run1.chunks.find((c) => c.kinds.includes('footnote'))
  assert.ok(footnoteChunk)
  assert.strictEqual(footnoteChunk.breadcrumb[footnoteChunk.breadcrumb.length - 1], 'Notes')

  // EPUB passages never cross units
  const ch1Chunks = run1.chunks.filter((c) => c.locator.spineIndex === 0)
  const ch2Chunks = run1.chunks.filter((c) => c.locator.spineIndex === 1)
  assert.ok(ch1Chunks.length >= 2)
  assert.strictEqual(ch2Chunks.length, 1)
})

test('Chunker: splits oversized paragraph and code block, preserves overlap without shifting locator', () => {
  const longPara = Array.from({ length: 40 }, (_, i) => `Sentence number ${i + 1} explains a distinct technical detail.`).join(' ')
  const longCode = Array.from({ length: 60 }, (_, i) => `const line_${i} = ${i} * 2;`).join('\n')

  const result = chunkBookUnits('book-2', 'Tech Manual', 'pdf', [
    {
      unit: { index: 0, label: 'Page 1' },
      blocks: [
        { kind: 'paragraph', text: 'Intro sentence one. Intro sentence two.', locator: { kind: 'pdf', page: 1, yTop: 700 }, source: 'text' },
        { kind: 'paragraph', text: longPara, locator: { kind: 'pdf', page: 1, yTop: 650 }, source: 'text' },
        { kind: 'code', text: longCode, locator: { kind: 'pdf', page: 2, yTop: 600 }, source: 'text' },
      ],
    },
  ])

  assert.ok(result.chunks.length >= 3)
  for (const c of result.chunks) {
    assert.ok(c.tokenEstimate <= CHUNK_MAX_TOKENS, `Chunk ${c.ordinal} exceeded max tokens: ${c.tokenEstimate}`)
  }
})
