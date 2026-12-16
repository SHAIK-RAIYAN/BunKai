/**
 * Main-thread EPUB text & structure extractor.
 * Uses a separate ePub instance (never touches the reader's rendition).
 * Normative rules: DOCUMENT_INGESTION.md §2.
 */

import ePub from 'epubjs'
import { TIME_SLICE_MS } from '../config.ts'
import { EngineError, type Block, type RagUnitInput } from '../types.ts'
import { normalizeBlockText, normalizeCodeText } from './textNormalize.ts'
import { normalizeToc, flattenToc } from '../../lib/tocUtils.ts'
import { updateDocumentMetadata } from '../../lib/db.ts'
import type { TocItem } from '../../components/Layout/SidebarContext.tsx'
import type { DocumentMetadata } from '../../types/index.ts'

export interface ExtractedUnit {
  unit: RagUnitInput
  blocks: Block[]
}

export interface EpubExtractionResult {
  title: string
  author: string
  lang?: string
  units: ExtractedUnit[]
  skippedUnits: number[]
  totalChars: number
}

interface SpineItemLike {
  index: number
  href: string
  linear?: string
}

interface SectionLike {
  load: (loader: unknown) => Promise<Document>
  unload: () => void
  document?: Document
  cfiFromElement?: (el: Element) => string
}

export function yieldToMain(): Promise<void> {
  const g = globalThis as { scheduler?: { yield?: () => Promise<void> } }
  if (typeof g.scheduler?.yield === 'function') {
    return g.scheduler.yield()
  }
  return new Promise((resolve) => setTimeout(resolve, 0))
}

function stripFragment(href: string): string {
  return href.split('#')[0].split('?')[0]
}

function chapterLabelFor(href: string, flatToc: TocItem[]): string | undefined {
  const clean = stripFragment(href)
  for (const item of flatToc) {
    const itemClean = stripFragment(item.href)
    if (itemClean && (itemClean === clean || item.href.endsWith(clean) || clean.endsWith(itemClean))) {
      return item.label
    }
  }
  return undefined
}

function fragmentHeadingsFor(href: string, flatToc: TocItem[]): Map<string, string> {
  const clean = stripFragment(href)
  const map = new Map<string, string>()
  for (const item of flatToc) {
    const [itemClean, frag] = item.href.split('#')
    if (frag && (itemClean === clean || itemClean.endsWith(clean) || clean.endsWith(itemClean))) {
      map.set(frag, item.label)
    }
  }
  return map
}

function getTextWithoutNoterefs(el: Element): string {
  const clone = el.cloneNode(true) as Element
  const refs = clone.querySelectorAll('sup a[epub\\:type="noteref"], a[role="doc-noteref"]')
  refs.forEach((r) => r.remove())
  return clone.textContent || ''
}

function tableToPipeRows(table: Element): string {
  const rows = Array.from(table.querySelectorAll('tr'))
  const lines: string[] = []
  for (const row of rows) {
    const cells = Array.from(row.querySelectorAll('th, td')).map((cell) =>
      normalizeBlockText(cell.textContent || ''),
    )
    if (cells.some(Boolean)) {
      lines.push(cells.join(' | '))
    }
  }
  return lines.join('\n')
}

function hasBlockChildren(el: Element): boolean {
  const blockTags = new Set([
    'P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'TABLE', 'SECTION', 'ARTICLE', 'ASIDE',
  ])
  for (const child of Array.from(el.children)) {
    if (blockTags.has(child.tagName.toUpperCase())) return true
  }
  return false
}

function isSkippedElement(el: Element): boolean {
  const tag = el.tagName.toUpperCase()
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return true
  if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return true
  if (tag === 'NAV') {
    const epubType = el.getAttribute('epub:type') || el.getAttribute('role') || ''
    if (epubType.includes('toc')) return true
  }
  return false
}

function safeCfiFor(section: SectionLike, el: Element): string | undefined {
  try {
    return section.cfiFromElement ? section.cfiFromElement(el) : undefined
  } catch {
    return undefined
  }
}

async function walkElementBlocks(
  root: Element,
  section: SectionLike,
  href: string,
  spineIndex: number,
  fragmentMap: Map<string, string>,
  signal?: AbortSignal,
): Promise<Block[]> {
  const blocks: Block[] = []
  let processedSinceYield = 0
  let sliceStart = performance.now()

  async function maybeYield() {
    processedSinceYield++
    if (processedSinceYield >= 200 || performance.now() - sliceStart >= TIME_SLICE_MS) {
      processedSinceYield = 0
      await yieldToMain()
      sliceStart = performance.now()
    }
  }

  async function visit(el: Element, inQuote = false): Promise<void> {
    if (signal?.aborted) return
    if (isSkippedElement(el)) return

    await maybeYield()

    const tag = el.tagName.toUpperCase()
    const id = el.getAttribute('id')
    if (id && fragmentMap.has(id)) {
      const tocLabel = fragmentMap.get(id)!
      const isSameHeading =
        /^H[1-6]$/.test(tag) &&
        normalizeBlockText(el.textContent || '').toLowerCase() === tocLabel.toLowerCase()
      if (!isSameHeading) {
        blocks.push({
          kind: 'heading',
          headingLevel: 3,
          text: normalizeBlockText(tocLabel),
          locator: { kind: 'epub', cfi: safeCfiFor(section, el), href, spineIndex },
          source: 'text',
        })
      }
    }

    const epubType = el.getAttribute('epub:type') || ''
    const role = el.getAttribute('role') || ''

    if (
      epubType.includes('footnote') ||
      epubType.includes('endnote') ||
      role === 'doc-footnote' ||
      role === 'doc-endnote'
    ) {
      const text = normalizeBlockText(getTextWithoutNoterefs(el))
      if (text) {
        blocks.push({
          kind: 'footnote',
          text: text.startsWith('Note:') ? text : `Note: ${text}`,
          locator: { kind: 'epub', cfi: safeCfiFor(section, el), href, spineIndex },
          source: 'text',
        })
      }
      return
    }

    if (/^H[1-6]$/.test(tag) || role === 'heading') {
      const levelNum = /^H([1-6])$/.test(tag)
        ? Number(tag.slice(1))
        : Number(el.getAttribute('aria-level') || '2')
      const headingLevel = Math.max(1, Math.min(6, levelNum || 2)) as 1 | 2 | 3 | 4 | 5 | 6
      const text = normalizeBlockText(getTextWithoutNoterefs(el))
      if (text) {
        blocks.push({
          kind: 'heading',
          headingLevel,
          text,
          locator: { kind: 'epub', cfi: safeCfiFor(section, el), href, spineIndex },
          source: 'text',
        })
      }
      return
    }

    if (tag === 'PRE') {
      const text = normalizeCodeText(el.textContent || '')
      if (text) {
        blocks.push({
          kind: 'code',
          text,
          locator: { kind: 'epub', cfi: safeCfiFor(section, el), href, spineIndex },
          source: 'text',
        })
      }
      return
    }

    if (tag === 'TABLE') {
      const caption = el.querySelector('caption')
      if (caption) {
        const capText = normalizeBlockText(caption.textContent || '')
        if (capText) {
          blocks.push({
            kind: 'caption',
            text: capText,
            locator: { kind: 'epub', cfi: safeCfiFor(section, caption), href, spineIndex },
            source: 'text',
          })
        }
      }
      const rowsText = tableToPipeRows(el)
      if (rowsText) {
        blocks.push({
          kind: 'table',
          text: rowsText,
          locator: { kind: 'epub', cfi: safeCfiFor(section, el), href, spineIndex },
          source: 'text',
        })
      }
      return
    }

    if (tag === 'MATH') {
      const alt = el.getAttribute('alttext') || el.textContent || ''
      const text = normalizeBlockText(alt)
      if (text) {
        blocks.push({
          kind: 'math',
          text,
          locator: { kind: 'epub', cfi: safeCfiFor(section, el), href, spineIndex },
          source: 'text',
        })
      }
      return
    }

    if (tag === 'FIGCAPTION') {
      const text = normalizeBlockText(el.textContent || '')
      if (text) {
        blocks.push({
          kind: 'caption',
          text: `Figure: ${text}`,
          locator: { kind: 'epub', cfi: safeCfiFor(section, el), href, spineIndex },
          source: 'text',
        })
      }
      return
    }

    if (tag === 'IMG') {
      const alt = normalizeBlockText(el.getAttribute('alt') || '')
      if (alt.length >= 4) {
        blocks.push({
          kind: 'caption',
          text: `Figure: ${alt}`,
          locator: { kind: 'epub', cfi: safeCfiFor(section, el), href, spineIndex },
          source: 'text',
        })
      }
      return
    }

    if (tag === 'LI') {
      const parentTag = el.parentElement?.tagName.toUpperCase()
      const idx = el.parentElement
        ? Array.from(el.parentElement.children).indexOf(el) + 1
        : 1
      const prefix = parentTag === 'OL' ? `${idx}. ` : '- '
      const text = normalizeBlockText(getTextWithoutNoterefs(el))
      if (text) {
        blocks.push({
          kind: 'list-item',
          text: `${prefix}${text}`,
          locator: { kind: 'epub', cfi: safeCfiFor(section, el), href, spineIndex },
          source: 'text',
        })
      }
      return
    }

    if (tag === 'BLOCKQUOTE') {
      if (hasBlockChildren(el)) {
        for (const child of Array.from(el.children)) {
          await visit(child, true)
        }
      } else {
        const text = normalizeBlockText(getTextWithoutNoterefs(el))
        if (text) {
          blocks.push({
            kind: 'quote',
            text,
            locator: { kind: 'epub', cfi: safeCfiFor(section, el), href, spineIndex },
            source: 'text',
          })
        }
      }
      return
    }

    if (tag === 'P' || (tag === 'DIV' && !hasBlockChildren(el))) {
      const text = normalizeBlockText(getTextWithoutNoterefs(el))
      if (text) {
        blocks.push({
          kind: text === '⁂' ? 'other' : inQuote ? 'quote' : 'paragraph',
          text,
          locator: { kind: 'epub', cfi: safeCfiFor(section, el), href, spineIndex },
          source: 'text',
        })
      }
      return
    }

    for (const child of Array.from(el.children)) {
      await visit(child, inQuote)
    }
  }

  await visit(root, false)
  return blocks
}

export async function extractEpubUnits(
  documentMeta: DocumentMetadata,
  fileBlob: Blob,
  opts?: {
    signal?: AbortSignal
    onUnit?: (unit: RagUnitInput, blocks: Block[], done: number, total: number) => Promise<void> | void
  },
): Promise<EpubExtractionResult> {
  const buffer = await fileBlob.arrayBuffer()
  const book = ePub(buffer)
  const units: ExtractedUnit[] = []
  const skippedUnits: number[] = []
  let totalChars = 0

  try {
    await book.ready
  } catch (err) {
    book.destroy()
    throw new EngineError('EXTRACT_EPUB_FAILED', "This EPUB couldn't be read.", false, err)
  }

  try {
    const metadata = await book.loaded.metadata
    const nav = await book.loaded.navigation
    const toc = normalizeToc((nav?.toc as unknown[]) || [])
    const flatToc = flattenToc(toc)

    const parsedTitle = metadata?.title?.trim() || documentMeta.title
    const parsedAuthor = metadata?.creator?.trim() || documentMeta.author || 'Unknown Author'
    const lang = metadata?.language?.trim() || undefined

    // Persist metadata back to IndexedDB if stored title/author look filename-derived
    if (
      (parsedTitle && parsedTitle !== documentMeta.title) ||
      (parsedAuthor && documentMeta.author === 'Unknown Author' && parsedAuthor !== 'Unknown Author')
    ) {
      updateDocumentMetadata(documentMeta.id, {
        title: parsedTitle,
        author: parsedAuthor,
      }).catch(() => {})
    }

    const spineObj = book.spine as unknown as { spineItems?: SpineItemLike[]; get: (idx: number) => SectionLike }
    const spineItems = spineObj?.spineItems || []
    const total = spineItems.length

    for (let i = 0; i < total; i++) {
      if (opts?.signal?.aborted) {
        throw new EngineError('CANCELLED', 'Extraction cancelled', false)
      }

      const item = spineItems[i]
      const section = spineObj.get(item.index)
      try {
        await section.load(book.load.bind(book))
        const doc = section.document
        if (!doc?.body) {
          skippedUnits.push(i)
          continue
        }

        const bodyTextLen = (doc.body.textContent || '').trim().length
        if (item.linear === 'no' && bodyTextLen < 200) {
          continue
        }

        const firstHeading = doc.body.querySelector('h1, h2, h3')
        const label =
          chapterLabelFor(item.href, flatToc) ||
          (firstHeading ? normalizeBlockText(firstHeading.textContent || '') : '') ||
          `Section ${i + 1}`

        const fragmentMap = fragmentHeadingsFor(item.href, flatToc)
        const blocks = await walkElementBlocks(
          doc.body,
          section,
          item.href,
          item.index,
          fragmentMap,
          opts?.signal,
        )

        const unit: RagUnitInput = { index: item.index, href: item.href, label }
        for (const b of blocks) totalChars += b.text.length
        units.push({ unit, blocks })

        if (opts?.onUnit) {
          await opts.onUnit(unit, blocks, i + 1, total)
        }
      } catch (err) {
        if (err instanceof EngineError && err.code === 'CANCELLED') throw err
        skippedUnits.push(i)
      } finally {
        try {
          section.unload()
        } catch {
          // Ignore unload errors
        }
      }

      await yieldToMain()
    }

    if (totalChars < 200) {
      throw new EngineError(
        'NO_TEXT_FOUND',
        'No readable text found. It may be an image-only document.',
        false,
      )
    }

    return {
      title: parsedTitle,
      author: parsedAuthor,
      lang,
      units,
      skippedUnits,
      totalChars,
    }
  } finally {
    try {
      book.destroy()
    } catch {
      // Ignore destroy errors
    }
  }
}
