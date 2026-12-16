import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildLexicalIndexForChunks,
  normalizeTerm,
  searchLexicalIndex,
  tokenizeForSearch,
} from '../src/rag/engine/lexicalIndex.ts'

test('Lexical Index: tokenizer handles accented Latin, numbers, and CJK bigrams', () => {
  const tokens = tokenizeForSearch('Café Section 4.2 in 1857 — 東京タワー')
  assert.ok(tokens.includes('Café'))
  assert.ok(tokens.includes('1857'))
  assert.ok(tokens.includes('東京'))
  assert.ok(tokens.includes('京タ'))
  assert.ok(tokens.includes('タワ'))

  assert.strictEqual(normalizeTerm('Café', true), 'cafe')
  assert.strictEqual(normalizeTerm('the', true), false) // English stopword dropped
  assert.strictEqual(normalizeTerm('the', false), 'the') // Non-English keeps it
  assert.strictEqual(normalizeTerm('a', true), false) // 1-char Latin dropped
  assert.strictEqual(normalizeTerm('4', true), '4') // 1-char digit kept
})

test('Lexical Index: heading boost, prefix search, and CJK search work', () => {
  const chunks = [
    {
      id: 'd:c:0',
      documentId: 'd',
      ordinal: 0,
      parentOrdinal: 0,
      text: 'The harbor lantern glowed softly.',
      breadcrumb: ['Book', 'Chapter 1'],
      kinds: ['paragraph'],
      locator: { kind: 'epub', positionRatio: 0 },
      charStart: 0,
      charEnd: 33,
      tokenEstimate: 8,
      source: 'text',
    },
    {
      id: 'd:c:1',
      documentId: 'd',
      ordinal: 1,
      parentOrdinal: 0,
      text: 'General discussion about navigation.',
      breadcrumb: ['Book', 'Lantern Signals'],
      kinds: ['paragraph'],
      locator: { kind: 'epub', positionRatio: 0.5 },
      charStart: 33,
      charEnd: 69,
      tokenEstimate: 8,
      source: 'text',
    },
    {
      id: 'd:c:2',
      documentId: 'd',
      ordinal: 2,
      parentOrdinal: 1,
      text: '東京タワーの夜景が美しい。',
      breadcrumb: ['Book', 'Tokyo'],
      kinds: ['paragraph'],
      locator: { kind: 'epub', positionRatio: 0.8 },
      charStart: 69,
      charEnd: 82,
      tokenEstimate: 6,
      source: 'text',
    },
  ]

  const index = buildLexicalIndexForChunks(chunks, 'en')
  // Heading boost should rank ordinal 1 above or competitive for "lantern"
  const hits = searchLexicalIndex(index, 'lantern', 10)
  assert.strictEqual(hits[0].ordinal, 1)

  // Prefix search (length >= 4)
  const prefixHits = searchLexicalIndex(index, 'navig', 10)
  assert.strictEqual(prefixHits[0].ordinal, 1)

  // CJK bigram search
  const cjkHits = searchLexicalIndex(index, '夜景', 10)
  assert.strictEqual(cjkHits[0].ordinal, 2)
})
