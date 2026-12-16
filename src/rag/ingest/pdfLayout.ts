/**
 * Pure PDF layout heuristics: line grouping, two-column ordering,
 * running header/footer removal, hyphenation, headings, lists, code, tables,
 * and PUA garbage detection.
 * Normative rules: DOCUMENT_INGESTION.md §3.3–3.5.
 */

import type { Block } from '../types.ts'
import { normalizeBlockText, normalizeCodeText } from './textNormalize.ts'

export interface PdfTextItemLike {
  str: string
  dir?: string
  transform: number[]
  width: number
  height: number
  fontName?: string
  hasEOL?: boolean
}

export interface PdfLineItem {
  str: string
  x: number
  y: number
  width: number
  fontSize: number
  fontName: string
  hasEOL: boolean
}

export interface PdfLine {
  text: string
  x: number
  y: number
  endX: number
  fontSize: number
  fontName: string
  isMonospace: boolean
  isBold: boolean
  items: PdfLineItem[]
}

const MONO_FONT_RE = /mono|courier|consol|menlo|source ?code|jetbrains/i
const BOLD_FONT_RE = /bold|black|heavy|semibold|demibold/i
const PAGE_NUM_RE = /^(?:\d+|page\s+\d+(?:\s+of\s+\d+)?|[ivxlcdm]{1,7})$/i
const LIST_ITEM_RE = /^(?:[•◦▪]|[-–*]\s+|\d+[.)]\s+|[a-z][.)]\s+)/i

/**
 * Returns true if > 30% of non-whitespace characters are PUA or replacement chars ().
 */
export function isGarbledText(text: string): boolean {
  const nonWs = text.replace(/\s+/g, '')
  if (nonWs.length === 0) return false
  let bad = 0
  for (const ch of nonWs) {
    const code = ch.charCodeAt(0)
    if (code === 0xfffd || (code >= 0xe000 && code <= 0xf8ff)) {
      bad++
    }
  }
  return bad / nonWs.length > 0.3
}

function getItemFontSize(item: PdfTextItemLike): number {
  if (item.height && item.height > 0) return item.height
  const t = item.transform || [12, 0, 0, 12, 0, 0]
  return Math.hypot(t[2] || 0, t[3] || 0) || Math.hypot(t[0] || 0, t[1] || 0) || 12
}

function buildLineFromItems(lineItems: PdfLineItem[]): PdfLine {
  lineItems.sort((a, b) => a.x - b.x)
  let text = ''
  let prevEnd = lineItems[0].x
  let maxFontSize = lineItems[0].fontSize
  let monoChars = 0
  let boldChars = 0
  let totalChars = 0

  for (let i = 0; i < lineItems.length; i++) {
    const it = lineItems[i]
    if (i > 0) {
      const gap = it.x - prevEnd
      if (gap > 0.25 * it.fontSize && !text.endsWith(' ') && !it.str.startsWith(' ')) {
        text += ' '
      }
    }
    text += it.str
    prevEnd = Math.max(prevEnd, it.x + it.width)
    if (it.fontSize > maxFontSize) maxFontSize = it.fontSize

    const len = it.str.trim().length
    totalChars += len
    if (MONO_FONT_RE.test(it.fontName)) monoChars += len
    if (BOLD_FONT_RE.test(it.fontName)) boldChars += len
  }

  return {
    text: text.trimEnd(),
    x: lineItems[0].x,
    y: lineItems[0].y,
    endX: prevEnd,
    fontSize: maxFontSize,
    fontName: lineItems[0].fontName,
    isMonospace: totalChars > 0 && monoChars / totalChars >= 0.6,
    isBold: totalChars > 0 && boldChars / totalChars >= 0.6,
    items: lineItems,
  }
}

/**
 * Groups pdf.js TextItems into visual lines, handling two-column layouts.
 */
export function groupIntoLines(
  rawItems: PdfTextItemLike[],
  pageWidth = 600,
): PdfLine[] {
  const mapped: PdfLineItem[] = []
  for (const it of rawItems) {
    if (!it || typeof it.str !== 'string') continue
    if (it.str.length === 0 && !it.hasEOL) continue
    const t = it.transform || [12, 0, 0, 12, 0, 0]
    mapped.push({
      str: it.str,
      x: t[4] ?? 0,
      y: t[5] ?? 0,
      width: it.width ?? 0,
      fontSize: getItemFontSize(it),
      fontName: it.fontName || '',
      hasEOL: Boolean(it.hasEOL),
    })
  }
  if (mapped.length === 0) return []

  // Sort top-to-bottom (y desc in PDF space), then left-to-right (x asc)
  mapped.sort((a, b) => {
    const yDiff = b.y - a.y
    if (Math.abs(yDiff) > 0.5) return yDiff
    return a.x - b.x
  })

  const lines: PdfLine[] = []
  let currentGroup: PdfLineItem[] = [mapped[0]]

  for (let i = 1; i < mapped.length; i++) {
    const item = mapped[i]
    const anchor = currentGroup[0]
    const tol = 0.5 * Math.max(anchor.fontSize, item.fontSize)
    const prev = currentGroup[currentGroup.length - 1]

    if (!prev.hasEOL && Math.abs(item.y - anchor.y) <= tol) {
      currentGroup.push(item)
    } else {
      const built = buildLineFromItems(currentGroup)
      if (built.text.length > 0) lines.push(built)
      currentGroup = [item]
    }
  }
  const lastBuilt = buildLineFromItems(currentGroup)
  if (lastBuilt.text.length > 0) lines.push(lastBuilt)

  return orderTwoColumnsIfDetected(lines, pageWidth)
}

function orderTwoColumnsIfDetected(lines: PdfLine[], pageWidth: number): PdfLine[] {
  if (lines.length < 6 || pageWidth <= 0) return lines

  const sortedX = [...lines].map((l) => l.x).sort((a, b) => a - b)
  let maxGap = 0
  let splitX = 0
  for (let i = 1; i < sortedX.length; i++) {
    const gap = sortedX[i] - sortedX[i - 1]
    if (gap > maxGap) {
      maxGap = gap
      splitX = (sortedX[i - 1] + sortedX[i]) / 2
    }
  }

  if (maxGap <= 0.15 * pageWidth) return lines

  const left = lines.filter((l) => l.x < splitX && l.endX <= splitX + 0.08 * pageWidth)
  const right = lines.filter((l) => l.x >= splitX)

  // Only treat as two-column if both columns hold >= 30% of lines and few lines span across
  const spanning = lines.length - (left.length + right.length)
  if (
    spanning <= Math.max(2, Math.floor(lines.length * 0.15)) &&
    left.length >= lines.length * 0.3 &&
    right.length >= lines.length * 0.3
  ) {
    const topSpanning = lines.filter(
      (l) => !left.includes(l) && !right.includes(l) && l.y >= Math.max(left[0]?.y ?? 0, right[0]?.y ?? 0),
    )
    const bottomSpanning = lines.filter(
      (l) => !left.includes(l) && !right.includes(l) && !topSpanning.includes(l),
    )
    return [...topSpanning, ...left, ...right, ...bottomSpanning]
  }

  return lines
}

export function normalizeHeaderFooterSignature(text: string): string {
  return text.trim().replace(/\d+/g, '#').replace(/\s+/g, ' ').toLowerCase()
}

/**
 * Builds a set of recurring header/footer signatures from warm-up sample pages.
 */
export function buildRunningHeaderFooterSet(
  samplePages: PdfLine[][],
  pageHeight: number,
): Set<string> {
  const counts = new Map<string, number>()
  const topThreshold = pageHeight * 0.92
  const bottomThreshold = pageHeight * 0.08

  for (const lines of samplePages) {
    if (lines.length === 0) continue
    const seenOnPage = new Set<string>()
    for (const line of [lines[0], lines[lines.length - 1]]) {
      if (line.y >= topThreshold || line.y <= bottomThreshold) {
        const sig = normalizeHeaderFooterSignature(line.text)
        if (sig && !seenOnPage.has(sig)) {
          seenOnPage.add(sig)
          counts.set(sig, (counts.get(sig) || 0) + 1)
        }
      }
    }
  }

  const minPages = Math.max(3, Math.ceil(samplePages.length * 0.3))
  const result = new Set<string>()
  for (const [sig, count] of counts.entries()) {
    if (count >= minPages) {
      result.add(sig)
    }
  }
  return result
}

export function removeRunningHeadersFooters(
  lines: PdfLine[],
  pageHeight: number,
  runningSet: Set<string>,
): PdfLine[] {
  const topThreshold = pageHeight * 0.92
  const bottomThreshold = pageHeight * 0.08

  return lines.filter((line) => {
    const inMargin = line.y >= topThreshold || line.y <= bottomThreshold
    if (!inMargin) return true
    const trimmed = line.text.trim()
    if (PAGE_NUM_RE.test(trimmed)) return false
    const sig = normalizeHeaderFooterSignature(trimmed)
    return !runningSet.has(sig)
  })
}

export function computeMedian(values: number[], fallback: number): number {
  if (values.length === 0) return fallback
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
}

function isTableCandidateLine(line: PdfLine): string[] | null {
  if (line.items.length < 3) return null
  const cells: string[] = []
  let current = line.items[0].str
  let prevEnd = line.items[0].x + line.items[0].width

  for (let i = 1; i < line.items.length; i++) {
    const it = line.items[i]
    const gap = it.x - prevEnd
    if (gap > 2 * line.fontSize) {
      cells.push(current.trim())
      current = it.str
    } else {
      current += (gap > 0.25 * it.fontSize ? ' ' : '') + it.str
    }
    prevEnd = Math.max(prevEnd, it.x + it.width)
  }
  cells.push(current.trim())
  const nonEmpty = cells.filter(Boolean)
  return nonEmpty.length >= 3 ? nonEmpty : null
}

function joinLinesWithHyphenation(lines: string[]): string {
  if (lines.length === 0) return ''
  let acc = lines[0].trim()
  for (let i = 1; i < lines.length; i++) {
    const next = lines[i].trim()
    if (!next) continue
    const hyphenMatch = acc.match(/^(.*?)([A-Za-z]{3,})-$/)
    if (hyphenMatch && /^[a-z]/.test(next)) {
      acc = `${hyphenMatch[1]}${hyphenMatch[2]}${next}`
    } else {
      acc = `${acc} ${next}`
    }
  }
  return acc
}

export interface LinesToBlocksOptions {
  pageNumber: number
  medianBodySize: number
  outlineTitles?: string[]
}

/**
 * Converts ordered PDF lines into structured Blocks.
 */
export function linesToBlocks(lines: PdfLine[], options: LinesToBlocksOptions): Block[] {
  if (lines.length === 0) return []
  const { pageNumber, medianBodySize, outlineTitles = [] } = options
  const normalizedOutlines = new Set(outlineTitles.map((t) => t.trim().toLowerCase()).filter(Boolean))

  // Compute median line vertical gap
  const gaps: number[] = []
  for (let i = 1; i < lines.length; i++) {
    const g = lines[i - 1].y - lines[i].y
    if (g > 0 && g < medianBodySize * 4) gaps.push(g)
  }
  const medianGap = computeMedian(gaps, medianBodySize * 1.25)

  const blocks: Block[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    // 1. Code block (>= 2 consecutive monospace lines)
    if (line.isMonospace && i + 1 < lines.length && lines[i + 1].isMonospace) {
      const codeLines: string[] = [line.text]
      const yTop = line.y
      i++
      while (i < lines.length && lines[i].isMonospace) {
        codeLines.push(lines[i].text)
        i++
      }
      const codeText = normalizeCodeText(codeLines.join('\n'))
      if (codeText) {
        blocks.push({
          kind: 'code',
          text: codeText,
          locator: { kind: 'pdf', page: pageNumber, yTop },
          source: 'text',
        })
      }
      continue
    }

    // 2. Table block (>= 3 consecutive table-candidate lines)
    const firstCells = isTableCandidateLine(line)
    if (firstCells && i + 2 < lines.length) {
      const tableRows: string[][] = [firstCells]
      const yTop = line.y
      let j = i + 1
      while (j < lines.length) {
        const rowCells = isTableCandidateLine(lines[j])
        if (!rowCells) break
        tableRows.push(rowCells)
        j++
      }
      if (tableRows.length >= 3) {
        const tableText = tableRows.map((r) => r.join(' | ')).join('\n')
        blocks.push({
          kind: 'table',
          text: tableText,
          locator: { kind: 'pdf', page: pageNumber, yTop },
          source: 'text',
        })
        i = j
        continue
      }
    }

    // 3. Heading detection
    const trimmed = line.text.trim()
    const nextGap = i + 1 < lines.length ? line.y - lines[i + 1].y : medianGap * 2
    const isLargeFont = line.fontSize >= medianBodySize * 1.2
    const isOutlineMatch = normalizedOutlines.has(trimmed.toLowerCase())
    const isBoldHeading = line.isBold && nextGap > medianGap * 1.35 && trimmed.length < 100
    if (trimmed.length > 0 && trimmed.length < 120 && (isLargeFont || isOutlineMatch || isBoldHeading)) {
      const ratio = line.fontSize / medianBodySize
      const headingLevel: 1 | 2 | 3 | 4 =
        ratio >= 1.7 ? 1 : ratio >= 1.45 ? 2 : ratio >= 1.25 ? 3 : 4
      const text = normalizeBlockText(trimmed)
      if (text) {
        blocks.push({
          kind: 'heading',
          headingLevel,
          text,
          locator: { kind: 'pdf', page: pageNumber, yTop: line.y },
          source: 'text',
        })
      }
      i++
      continue
    }

    // 4. List item
    if (LIST_ITEM_RE.test(trimmed)) {
      const itemLines = [trimmed]
      const yTop = line.y
      const baseX = line.x
      i++
      while (i < lines.length) {
        const cur = lines[i]
        const curTrim = cur.text.trim()
        const gap = lines[i - 1].y - cur.y
        if (
          gap > medianGap * 1.5 ||
          LIST_ITEM_RE.test(curTrim) ||
          cur.fontSize >= medianBodySize * 1.2 ||
          cur.isMonospace ||
          Math.abs(cur.x - baseX) > cur.fontSize * 2.5
        ) {
          break
        }
        itemLines.push(curTrim)
        i++
      }
      const text = normalizeBlockText(joinLinesWithHyphenation(itemLines))
      if (text) {
        blocks.push({
          kind: 'list-item',
          text,
          locator: { kind: 'pdf', page: pageNumber, yTop },
          source: 'text',
        })
      }
      continue
    }

    // 5. Paragraph accumulation
    const paraLines = [trimmed]
    const yTop = line.y
    const startX = line.x
    const startFont = line.fontSize
    i++

    while (i < lines.length) {
      const prev = lines[i - 1]
      const cur = lines[i]
      const curTrim = cur.text.trim()
      const gap = prev.y - cur.y
      const fontDiff = Math.abs(cur.fontSize - startFont) / startFont
      const indentDiff = Math.abs(cur.x - startX)

      if (
        gap > medianGap * 1.5 ||
        gap < -medianBodySize * 2 || // column jump
        fontDiff > 0.15 ||
        indentDiff > startFont ||
        LIST_ITEM_RE.test(curTrim) ||
        cur.isMonospace ||
        normalizedOutlines.has(curTrim.toLowerCase())
      ) {
        break
      }
      paraLines.push(curTrim)
      i++
    }

    const joined = normalizeBlockText(joinLinesWithHyphenation(paraLines))
    if (joined) {
      blocks.push({
        kind: joined === '⁂' ? 'other' : 'paragraph',
        text: joined,
        locator: { kind: 'pdf', page: pageNumber, yTop },
        source: 'text',
      })
    }
  }

  return blocks
}
