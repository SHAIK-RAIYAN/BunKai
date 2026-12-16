import test from 'node:test'
import assert from 'node:assert/strict'
import {
  isSceneBreakText,
  normalizeBlockText,
  normalizeCodeText,
  normalizeForSearch,
} from '../src/rag/ingest/textNormalize.ts'

test('Text Normalize: NFC, soft hyphens, NBSP, zero-width chars', () => {
  // e + combining acute accent -> NFC é
  const decomposed = 'caf\u0065\u0301\u00AD\u200B\u00A0\u00A0world\uFEFF'
  assert.strictEqual(normalizeBlockText(decomposed), 'café world')
})

test('Text Normalize: removes attached footnote markers but keeps standalone numbers', () => {
  assert.strictEqual(normalizeBlockText('The treaty¹² was signed in 1857 [3].'), 'The treaty was signed in 1857 [3].')
  assert.strictEqual(normalizeBlockText('See chapter[12] for details.'), 'See chapter for details.')
})

test('Text Normalize: collapses decorative scene breaks to ⁂', () => {
  assert.strictEqual(isSceneBreakText('* * *'), true)
  assert.strictEqual(normalizeBlockText('  *  *  *  '), '⁂')
  assert.strictEqual(normalizeBlockText('———'), '⁂')
  assert.strictEqual(normalizeBlockText('Regular text --- with dashes'), 'Regular text --- with dashes')
})

test('Text Normalize: code blocks preserve indentation and newlines', () => {
  const code = '\nfunction add(a, b) {\n\treturn a + b;   \n}\n'
  assert.strictEqual(normalizeCodeText(code), 'function add(a, b) {\n  return a + b;\n}')
})

test('Text Normalize: normalizeForSearch folds curly quotes', () => {
  assert.strictEqual(normalizeForSearch('“It’s fine,” she said.'), '"It\'s fine," she said.')
})
