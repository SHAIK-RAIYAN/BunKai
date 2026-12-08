import test from 'node:test'
import assert from 'node:assert/strict'
import {
  OCR_LANGUAGES,
  OCR_MIN_CONFIDENCE,
  ocrParagraphsToBlocks,
} from '../src/rag/ocr/ocrService.ts'

test('OCR: ocrParagraphsToBlocks filters low-confidence paragraphs and sets source=ocr', () => {
  assert.equal(OCR_MIN_CONFIDENCE, 60)
  assert.ok(OCR_LANGUAGES.some((l) => l.code === 'eng'))

  const { blocks, droppedCount } = ocrParagraphsToBlocks(
    [
      {
        paragraphs: [
          { text: '  Clear scanned paragraph.  ', confidence: 88, bbox: { y0: 120 } },
          { text: 'Garbled smudge ###', confidence: 42, bbox: { y0: 250 } },
          { text: '   ', confidence: 95, bbox: { y0: 300 } },
        ],
      },
    ],
    7,
  )

  assert.equal(droppedCount, 1)
  assert.equal(blocks.length, 1)
  assert.equal(blocks[0].source, 'ocr')
  assert.equal(blocks[0].locator.kind, 'pdf')
  assert.equal(blocks[0].locator.page, 7)
  assert.equal(blocks[0].locator.yTop, 120)
  assert.equal(blocks[0].text, 'Clear scanned paragraph.')
})
