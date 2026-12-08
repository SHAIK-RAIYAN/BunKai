/**
 * Opt-in OCR service for scanned PDF pages using tesseract.js 7.0.0.
 * Assets are loaded from pinned versioned CDN URLs and cached in IndexedDB.
 * Normative rules: DOCUMENT_INGESTION.md §7.
 */

import type { Block } from '../types.ts'

export const TESSERACT_WORKER_PATH =
  'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/worker.min.js'
export const TESSERACT_CORE_PATH =
  'https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0'
export const TESSERACT_LANG_PATH = 'https://tessdata.projectnaptha.com/4.0.0'

export const OCR_MIN_CONFIDENCE = 60

export const OCR_LANGUAGES: Array<{ code: string; label: string }> = [
  { code: 'eng', label: 'English' },
  { code: 'spa', label: 'Spanish' },
  { code: 'fra', label: 'French' },
  { code: 'deu', label: 'German' },
  { code: 'ita', label: 'Italian' },
  { code: 'por', label: 'Portuguese' },
  { code: 'hin', label: 'Hindi' },
  { code: 'ara', label: 'Arabic' },
  { code: 'chi_sim', label: 'Chinese (Simplified)' },
  { code: 'jpn', label: 'Japanese' },
]

export interface OcrParagraphLike {
  text: string
  confidence: number
  bbox: { y0: number }
}

export interface OcrBlockLike {
  paragraphs: OcrParagraphLike[]
}

export function ocrParagraphsToBlocks(
  ocrBlocks: OcrBlockLike[] | null | undefined,
  pageNumber: number,
  minConfidence: number = OCR_MIN_CONFIDENCE,
): { blocks: Block[]; droppedCount: number } {
  const blocks: Block[] = []
  let droppedCount = 0

  if (!ocrBlocks) return { blocks, droppedCount }

  for (const b of ocrBlocks) {
    for (const p of b.paragraphs ?? []) {
      const clean = (p.text ?? '').replace(/\s+/g, ' ').trim()
      if (!clean) continue
      if (p.confidence < minConfidence) {
        droppedCount++
        continue
      }
      blocks.push({
        kind: 'paragraph',
        text: clean,
        locator: {
          kind: 'pdf',
          page: pageNumber,
          yTop: Math.round(p.bbox?.y0 ?? 0),
        },
        source: 'ocr',
      })
    }
  }

  return { blocks, droppedCount }
}

export async function fetchLanguageSizeBytes(langCode: string): Promise<number | null> {
  try {
    const res = await fetch(`${TESSERACT_LANG_PATH}/${langCode}.traineddata.gz`, {
      method: 'HEAD',
    })
    if (!res.ok) return null
    const len = res.headers.get('content-length')
    return len ? Number.parseInt(len, 10) : null
  } catch {
    return null
  }
}

export interface RunOcrOptions {
  documentId: string
  fileBlob: Blob
  scannedPages: number[]
  languages: string[]
  signal?: AbortSignal
  onPageProgress?: (done: number, total: number) => void
  onAppendPageBlocks: (pageNumber: number, blocks: Block[]) => Promise<void>
}

export async function runPdfOcr(opts: RunOcrOptions): Promise<{
  ocrPages: number[]
  droppedParagraphs: number
}> {
  const {
    scannedPages,
    languages,
    fileBlob,
    signal,
    onPageProgress,
    onAppendPageBlocks,
  } = opts

  if (scannedPages.length === 0) {
    return { ocrPages: [], droppedParagraphs: 0 }
  }

  const [{ createWorker, OEM }, { pdfjsLib }, { detectCapabilities }] =
    await Promise.all([
      import('tesseract.js'),
      import('../../lib/pdfWorker.ts'),
      import('../device/capabilities.ts'),
    ])

  const caps = await detectCapabilities()
  const concurrency = caps.tier === 'high' ? 2 : 1
  const langArg = languages.length > 0 ? languages : ['eng']

  const buf = await fileBlob.arrayBuffer()
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise

  const workers = await Promise.all(
    Array.from({ length: Math.min(concurrency, scannedPages.length) }, () =>
      createWorker(langArg, OEM.LSTM_ONLY, {
        workerPath: TESSERACT_WORKER_PATH,
        corePath: TESSERACT_CORE_PATH,
        langPath: TESSERACT_LANG_PATH,
      }),
    ),
  )

  const ocrPages: number[] = []
  let droppedParagraphs = 0
  let done = 0

  const renderAndRecognize = async (
    worker: (typeof workers)[number],
    pageNum: number,
  ) => {
    const page = await pdf.getPage(pageNum)
    const baseVp = page.getViewport({ scale: 1 })
    const scale = Math.min(2, 1600 / Math.max(1, baseVp.width))
    const vp = page.getViewport({ scale })

    const useOffscreen = typeof OffscreenCanvas !== 'undefined'
    const canvas = useOffscreen
      ? new OffscreenCanvas(Math.ceil(vp.width), Math.ceil(vp.height))
      : document.createElement('canvas')

    if (!useOffscreen) {
      ;(canvas as HTMLCanvasElement).width = Math.ceil(vp.width)
      ;(canvas as HTMLCanvasElement).height = Math.ceil(vp.height)
    }

    const ctx = canvas.getContext('2d')
    if (ctx) {
      await page.render({
        canvasContext: ctx as unknown as CanvasRenderingContext2D,
        viewport: vp,
        canvas: canvas as unknown as HTMLCanvasElement,
      }).promise
    }
    page.cleanup()

    const { data } = await worker.recognize(canvas, undefined, { blocks: true })
    const { blocks, droppedCount } = ocrParagraphsToBlocks(data.blocks, pageNum)
    droppedParagraphs += droppedCount
    if (blocks.length > 0) {
      await onAppendPageBlocks(pageNum, blocks)
    }
    ocrPages.push(pageNum)
    done++
    onPageProgress?.(done, scannedPages.length)
  }

  try {
    let cursor = 0
    const nextPage = () => {
      if (signal?.aborted || cursor >= scannedPages.length) return null
      return scannedPages[cursor++]
    }

    await Promise.all(
      workers.map(async (worker) => {
        while (true) {
          const p = nextPage()
          if (p === null) break
          await renderAndRecognize(worker, p)
        }
      }),
    )
  } finally {
    await Promise.all(workers.map((w) => w.terminate().catch(() => {})))
    await pdf.cleanup().catch(() => {})
  }

  return { ocrPages, droppedParagraphs }
}
