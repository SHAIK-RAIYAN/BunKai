/**
 * Main-thread PDF text & structure extractor using pdf.js worker.
 * Performs warm-up header/footer sampling, scanned-page detection, and layout heuristics.
 * Normative rules: DOCUMENT_INGESTION.md §3.
 */

import { SCANNED_PAGE_MIN_CHARS } from '../config.ts'
import { EngineError, type Block, type RagUnitInput } from '../types.ts'
import { pdfjsLib } from '../../lib/pdfWorker.ts'
import { extractPdfToc } from '../../lib/pdfOutline.ts'
import { extractImageRectangles } from '../../lib/pdfImageDetector.ts'
import type { TocItem } from '../../components/Layout/SidebarContext.tsx'
import type { DocumentMetadata } from '../../types/index.ts'
import {
  buildRunningHeaderFooterSet,
  computeMedian,
  groupIntoLines,
  isGarbledText,
  linesToBlocks,
  removeRunningHeadersFooters,
  type PdfLine,
  type PdfTextItemLike,
} from './pdfLayout.ts'
import { yieldToMain, type ExtractedUnit } from './epubExtractor.ts'

export interface PdfExtractionResult {
  title: string
  author: string
  lang?: string
  units: ExtractedUnit[]
  scannedPages: number[]
  skippedUnits: number[]
  totalChars: number
}

interface OutlinePageEntry {
  page: number
  label: string
}

function flattenOutlinePages(items: TocItem[]): OutlinePageEntry[] {
  const entries: OutlinePageEntry[] = []
  function walk(list: TocItem[]) {
    for (const item of list) {
      const m = item.href.match(/pdf:page=(\d+)/)
      if (m) {
        entries.push({ page: Number(m[1]), label: item.label })
      }
      if (item.subitems) walk(item.subitems)
    }
  }
  walk(items)
  return entries.sort((a, b) => a.page - b.page)
}

function outlineLabelForPage(pageNumber: number, entries: OutlinePageEntry[]): string | undefined {
  let current: string | undefined
  for (const entry of entries) {
    if (entry.page <= pageNumber) current = entry.label
    else break
  }
  return current
}

function outlineTitlesOnPage(pageNumber: number, entries: OutlinePageEntry[]): string[] {
  return entries.filter((e) => e.page === pageNumber).map((e) => e.label)
}

function isPasswordError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const name = 'name' in err ? String((err as { name: unknown }).name) : ''
  const msg = 'message' in err ? String((err as { message: unknown }).message) : ''
  return name === 'PasswordException' || /password/i.test(msg)
}

export async function extractPdfUnits(
  documentMeta: DocumentMetadata,
  fileBlob: Blob,
  opts?: {
    signal?: AbortSignal
    onUnit?: (unit: RagUnitInput, blocks: Block[], done: number, total: number) => Promise<void> | void
  },
): Promise<PdfExtractionResult> {
  const data = new Uint8Array(await fileBlob.arrayBuffer())
  const loadingTask = pdfjsLib.getDocument({
    data,
    cMapUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/standard_fonts/',
  })

  try {
    let pdf
    try {
      pdf = await loadingTask.promise
    } catch (err) {
      if (isPasswordError(err)) {
        throw new EngineError('EXTRACT_PDF_PASSWORD', 'This PDF is password-protected.', false, err)
      }
      throw new EngineError('EXTRACT_PDF_FAILED', 'Could not open this PDF for preparation.', false, err)
    }

    const outline = await extractPdfToc(pdf)
    const outlinePages = flattenOutlinePages(outline)
    const numPages = pdf.numPages

    // Warm-up pass over first min(12, numPages) pages for header/footer signatures + median font size
    const warmupCount = Math.min(12, numPages)
    const warmupLines: PdfLine[][] = []
    const sampleFontSizes: number[] = []
    let warmupPageHeight = 792
    let detectedLang: string | undefined

    for (let p = 1; p <= warmupCount; p++) {
      if (opts?.signal?.aborted) {
        throw new EngineError('CANCELLED', 'Extraction cancelled', false)
      }
      const page = await pdf.getPage(p)
      try {
        const viewport = page.getViewport({ scale: 1 })
        warmupPageHeight = viewport.height
        const content = await page.getTextContent({
          includeMarkedContent: false,
          disableNormalization: false,
        })
        if (!detectedLang && content.lang) {
          detectedLang = content.lang
        }
        const items = content.items.filter(
          (it): it is PdfTextItemLike & typeof it => 'str' in it,
        )
        const lines = groupIntoLines(items, viewport.width)
        warmupLines.push(lines)
        for (const l of lines) {
          if (l.text.length > 20) sampleFontSizes.push(l.fontSize)
        }
      } finally {
        page.cleanup()
      }
      await yieldToMain()
    }

    const runningHeaderFooterSet = buildRunningHeaderFooterSet(warmupLines, warmupPageHeight)
    const medianBodySize = computeMedian(sampleFontSizes, 12)

    const units: ExtractedUnit[] = []
    const scannedPages: number[] = []
    const skippedUnits: number[] = []
    let totalChars = 0

    for (let pageNumber = 1; pageNumber <= numPages; pageNumber++) {
      if (opts?.signal?.aborted) {
        throw new EngineError('CANCELLED', 'Extraction cancelled', false)
      }

      const page = await pdf.getPage(pageNumber)
      try {
        const viewport = page.getViewport({ scale: 1 })
        const content = await page.getTextContent({
          includeMarkedContent: false,
          disableNormalization: false,
        })
        const items = content.items.filter(
          (it): it is PdfTextItemLike & typeof it => 'str' in it,
        )

        const rawJoined = items.map((it) => it.str).join('').replace(/\s+/g, '')
        if (rawJoined.length < SCANNED_PAGE_MIN_CHARS || isGarbledText(rawJoined)) {
          try {
            const opList = await page.getOperatorList()
            const rects = extractImageRectangles(
              opList,
              viewport.transform,
              viewport.width,
              viewport.height,
              pdfjsLib.OPS as unknown as Record<string, number>,
            )
            if (rects.some((r) => r.isFullPage) || isGarbledText(rawJoined)) {
              scannedPages.push(pageNumber)
            }
          } catch {
            // Skip operator list errors
          }
          continue
        }

        const rawLines = groupIntoLines(items, viewport.width)
        const cleanedLines = removeRunningHeadersFooters(
          rawLines,
          viewport.height,
          runningHeaderFooterSet,
        )
        const blocks = linesToBlocks(cleanedLines, {
          pageNumber,
          medianBodySize,
          outlineTitles: outlineTitlesOnPage(pageNumber, outlinePages),
        })

        const label = outlineLabelForPage(pageNumber, outlinePages) || `Page ${pageNumber}`
        const unit: RagUnitInput = { index: pageNumber - 1, label }
        for (const b of blocks) totalChars += b.text.length
        units.push({ unit, blocks })

        if (opts?.onUnit) {
          await opts.onUnit(unit, blocks, pageNumber, numPages)
        }
      } catch (err) {
        if (err instanceof EngineError && err.code === 'CANCELLED') throw err
        skippedUnits.push(pageNumber - 1)
      } finally {
        page.cleanup()
      }

      await yieldToMain()
    }

    if (totalChars < 200 && scannedPages.length === 0) {
      throw new EngineError(
        'NO_TEXT_FOUND',
        'No readable text found. It may be a scanned document — try OCR.',
        false,
      )
    }

    return {
      title: documentMeta.title,
      author: documentMeta.author || 'Unknown Author',
      lang: detectedLang,
      units,
      scannedPages,
      skippedUnits,
      totalChars,
    }
  } finally {
    try {
      await loadingTask.destroy()
    } catch {
      // Ignore destroy errors
    }
  }
}
