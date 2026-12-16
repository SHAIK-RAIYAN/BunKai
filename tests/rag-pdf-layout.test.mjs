import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  buildRunningHeaderFooterSet,
  groupIntoLines,
  isGarbledText,
  linesToBlocks,
  removeRunningHeadersFooters,
} from '../src/rag/ingest/pdfLayout.ts'

const fixture = JSON.parse(
  fs.readFileSync(path.resolve('tests/fixtures/pdf-items/synthetic-pages.json'), 'utf8'),
)

test('PDF Layout: groupIntoLines handles y-tolerance and two-column ordering', () => {
  const lines = groupIntoLines(fixture.twoColumnItems, 600)
  assert.strictEqual(lines.length, 6)
  assert.deepStrictEqual(
    lines.map((l) => l.text),
    [
      'Left first line',
      'Left second line',
      'Left third line',
      'Right first line',
      'Right second line',
      'Right third line',
    ],
  )
})

test('PDF Layout: linesToBlocks detects heading, hyphen join, list-item, and mono code', () => {
  const lines = groupIntoLines(fixture.structuredItems, 600)
  const blocks = linesToBlocks(lines, { pageNumber: 4, medianBodySize: 12 })

  assert.strictEqual(blocks[0].kind, 'heading')
  assert.strictEqual(blocks[0].text, 'Chapter Title')
  assert.strictEqual(blocks[0].locator.page, 4)

  assert.strictEqual(blocks[1].kind, 'paragraph')
  assert.strictEqual(blocks[1].text, 'This is an extraordinary paragraph.')

  assert.strictEqual(blocks[2].kind, 'list-item')
  assert.strictEqual(blocks[2].text, '• First bullet item')

  assert.strictEqual(blocks[3].kind, 'code')
  assert.strictEqual(blocks[3].text, 'const x = 1;\nconst y = 2;')
})

test('PDF Layout: removes recurring headers/footers and page numbers across 10 pages', () => {
  const pages = []
  for (let p = 1; p <= 10; p++) {
    pages.push([
      { text: 'Book Title Header', x: 60, y: 760, endX: 180, fontSize: 10, fontName: '', isMonospace: false, isBold: false, items: [] },
      { text: `Body line on page ${p}`, x: 60, y: 500, endX: 200, fontSize: 12, fontName: '', isMonospace: false, isBold: false, items: [] },
      { text: `${p}`, x: 300, y: 30, endX: 310, fontSize: 10, fontName: '', isMonospace: false, isBold: false, items: [] },
    ])
  }

  const runningSet = buildRunningHeaderFooterSet(pages, 800)
  const cleaned = removeRunningHeadersFooters(pages[4], 800, runningSet)
  assert.strictEqual(cleaned.length, 1)
  assert.strictEqual(cleaned[0].text, 'Body line on page 5')
})

test('PDF Layout: detects PUA / replacement-character garbage pages', () => {
  assert.strictEqual(isGarbledText('Normal readable text'), false)
  assert.strictEqual(isGarbledText('\uE001\uE002\uE003\uFFFDabc'), true)
})
