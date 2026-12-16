/**
 * Structure-aware deterministic chunker (passages + parent sections + breadcrumbs).
 * Pure module — runs in RAG worker and in Node tests.
 * Normative rules: DOCUMENT_INGESTION.md §5.
 */

import {
  CHUNK_MAX_TOKENS,
  CHUNK_MIN_TOKENS,
  CHUNK_OVERLAP_SENTENCES,
  CHUNK_TARGET_TOKENS,
  PARENT_MAX_TOKENS,
} from '../config.ts'
import { estimateTokens } from '../generation/tokenBudget.ts'
import type {
  Block,
  BlockKind,
  Locator,
  RagChunkRecord,
  RagParentRecord,
  RagUnit,
  RagUnitInput,
} from '../types.ts'

export interface ChunkedBookResult {
  chunks: RagChunkRecord[]
  parents: RagParentRecord[]
  units: RagUnit[]
  totalChars: number
}

interface PendingPassage {
  blocks: Block[]
  overlapPrefix?: string
  tokens: number
  unitIndex: number
  breadcrumb: string[]
  isFootnote: boolean
}

function splitIntoSentences(text: string): string[] {
  try {
    if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
      const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' })
      const segments: string[] = []
      for (const seg of segmenter.segment(text)) {
        const s = seg.segment.trim()
        if (s) segments.push(s)
      }
      if (segments.length > 0) return segments
    }
  } catch {
    // Fallback below
  }
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function splitLongBlockText(block: Block, maxTokens: number): string[] {
  const parts = block.kind === 'code' ? block.text.split('\n') : splitIntoSentences(block.text)
  const sep = block.kind === 'code' ? '\n' : ' '
  const pieces: string[] = []
  let current = ''

  for (const part of parts) {
    const candidate = current ? `${current}${sep}${part}` : part
    if (estimateTokens(candidate) > maxTokens && current) {
      pieces.push(current)
      current = part
    } else if (estimateTokens(part) > maxTokens) {
      // Single sentence/line exceeds maxTokens: hard-split by character budget
      if (current) {
        pieces.push(current)
        current = ''
      }
      const maxChars = maxTokens * 4
      for (let i = 0; i < part.length; i += maxChars) {
        pieces.push(part.slice(i, i + maxChars))
      }
    } else {
      current = candidate
    }
  }
  if (current) pieces.push(current)
  return pieces
}

function getLastSentences(text: string, count: number): string | undefined {
  if (count <= 0) return undefined
  const sentences = splitIntoSentences(text)
  if (sentences.length === 0) return undefined
  return sentences.slice(-count).join(' ')
}

function updateBreadcrumb(
  current: string[],
  headingText: string,
  level?: number,
): string[] {
  const bookTitle = current[0] || 'Book'
  if (level !== undefined && level <= 1) {
    return [bookTitle, headingText]
  }
  if (level !== undefined && level === 2) {
    return [bookTitle, headingText]
  }
  // Level 3+: keep bookTitle + chapter (if any) + section
  if (current.length >= 2) {
    return [bookTitle, current[1], headingText]
  }
  return [bookTitle, headingText]
}

export class IncrementalChunker {
  private documentId: string
  private bookTitle: string
  private format: 'epub' | 'pdf'
  private breadcrumb: string[]
  private chunks: RagChunkRecord[] = []
  private parents: RagParentRecord[] = []
  private units: RagUnit[] = []

  private currentPassage: PendingPassage | null = null
  private currentParentOrdinal = 0
  private currentParentTokens = 0
  private currentParentFirstChunk = 0
  private currentParentBreadcrumb: string[]

  constructor(documentId: string, bookTitle: string, format: 'epub' | 'pdf') {
    this.documentId = documentId
    this.bookTitle = bookTitle
    this.format = format
    this.breadcrumb = [bookTitle]
    this.currentParentBreadcrumb = [bookTitle]
  }

  appendUnit(unit: RagUnitInput, blocks: Block[]): number {
    const unitRecord: RagUnit = {
      index: unit.index,
      href: unit.href,
      label: unit.label,
      firstChunkOrdinal: -1,
      lastChunkOrdinal: -1,
    }
    const unitStartOrdinal = this.chunks.length

    if (this.format === 'epub') {
      this.flushPassage(false)
      this.flushParent()
      this.breadcrumb = [this.bookTitle, unit.label]
      this.currentParentBreadcrumb = [...this.breadcrumb]
    } else {
      const isOutlineLabel = !/^Page \d+$/i.test(unit.label)
      if (isOutlineLabel && unit.label !== this.breadcrumb[1]) {
        this.flushPassage(false)
        this.flushParent()
        this.breadcrumb = [this.bookTitle, unit.label]
        this.currentParentBreadcrumb = [...this.breadcrumb]
      }
    }

    for (const block of blocks) {
      if (!block.text || !block.text.trim()) continue

      if (block.kind === 'other' && block.text === '⁂') {
        if (this.currentPassage && this.currentPassage.tokens >= CHUNK_MIN_TOKENS) {
          this.flushPassage(false)
        }
        continue
      }

      if (block.kind === 'heading') {
        this.flushPassage(false)
        this.flushParent()
        this.breadcrumb = updateBreadcrumb(this.breadcrumb, block.text, block.headingLevel)
        this.currentParentBreadcrumb = [...this.breadcrumb]
        continue
      }

      const isFootnote = block.kind === 'footnote'
      const targetBreadcrumb = isFootnote
        ? [this.breadcrumb[0], this.breadcrumb[1] || unit.label, 'Notes'].slice(0, 3)
        : [...this.breadcrumb]

      if (this.currentPassage && this.currentPassage.isFootnote !== isFootnote) {
        this.flushPassage(false)
      }

      const blockTokens = estimateTokens(block.text)

      if (blockTokens > CHUNK_MAX_TOKENS) {
        this.flushPassage(false)
        const pieces = splitLongBlockText(block, CHUNK_MAX_TOKENS)
        for (const piece of pieces) {
          this.emitDirectPassage(
            [{ ...block, text: piece }],
            targetBreadcrumb,
            unit.index,
          )
        }
        continue
      }

      if (
        this.currentPassage &&
        this.currentPassage.tokens + blockTokens > CHUNK_TARGET_TOKENS &&
        this.currentPassage.tokens >= CHUNK_MIN_TOKENS
      ) {
        this.flushPassage(!isFootnote && block.kind !== 'code')
      }

      if (!this.currentPassage) {
        this.currentPassage = {
          blocks: [block],
          tokens: blockTokens,
          unitIndex: unit.index,
          breadcrumb: targetBreadcrumb,
          isFootnote,
        }
      } else {
        this.currentPassage.blocks.push(block)
        this.currentPassage.tokens += blockTokens
      }
    }

    if (this.chunks.length > unitStartOrdinal) {
      unitRecord.firstChunkOrdinal = unitStartOrdinal
      unitRecord.lastChunkOrdinal = this.chunks.length - 1
    } else if (this.currentPassage && this.currentPassage.unitIndex === unit.index) {
      unitRecord.firstChunkOrdinal = this.chunks.length
      unitRecord.lastChunkOrdinal = this.chunks.length
    }
    this.units.push(unitRecord)

    return this.chunks.length
  }

  private emitDirectPassage(
    blocks: Block[],
    breadcrumb: string[],
    _unitIndex: number,
    overlapPrefix?: string,
  ): void {
    const bodyText = blocks.map((b) => b.text).join('\n\n')
    const fullText = overlapPrefix ? `${overlapPrefix}\n\n${bodyText}` : bodyText
    const tokenEstimate = estimateTokens(fullText)

    if (
      this.currentParentTokens > 0 &&
      this.currentParentTokens + tokenEstimate > PARENT_MAX_TOKENS
    ) {
      this.flushParent()
    }

    const firstLoc = blocks[0].locator
    const lastLoc = blocks[blocks.length - 1].locator
    const locator: Locator = {
      ...firstLoc,
      pageEnd:
        firstLoc.kind === 'pdf' && lastLoc.page && firstLoc.page && lastLoc.page > firstLoc.page
          ? lastLoc.page
          : undefined,
      positionRatio: 0,
    }

    const kinds: BlockKind[] = []
    for (const b of blocks) {
      if (!kinds.includes(b.kind)) kinds.push(b.kind)
    }

    const ordinal = this.chunks.length
    const chunk: RagChunkRecord = {
      id: `${this.documentId}:c:${ordinal}`,
      documentId: this.documentId,
      ordinal,
      parentOrdinal: this.currentParentOrdinal,
      text: fullText,
      breadcrumb: [...breadcrumb],
      kinds,
      locator,
      charStart: 0,
      charEnd: 0,
      tokenEstimate,
      source: blocks.some((b) => b.source === 'ocr') ? 'ocr' : 'text',
    }

    this.chunks.push(chunk)
    this.currentParentTokens += tokenEstimate
    this.currentParentBreadcrumb = [...breadcrumb]
  }

  private flushPassage(carryOverlap: boolean): void {
    if (!this.currentPassage || this.currentPassage.blocks.length === 0) {
      this.currentPassage = null
      return
    }

    const p = this.currentPassage
    let nextOverlap: string | undefined
    if (carryOverlap && CHUNK_OVERLAP_SENTENCES > 0) {
      const lastBlock = p.blocks[p.blocks.length - 1]
      if (lastBlock.kind !== 'code' && lastBlock.kind !== 'table') {
        nextOverlap = getLastSentences(lastBlock.text, CHUNK_OVERLAP_SENTENCES)
      }
    }

    this.emitDirectPassage(p.blocks, p.breadcrumb, p.unitIndex, p.overlapPrefix)

    if (nextOverlap) {
      this.currentPassage = {
        blocks: [],
        overlapPrefix: nextOverlap,
        tokens: estimateTokens(nextOverlap),
        unitIndex: p.unitIndex,
        breadcrumb: p.breadcrumb,
        isFootnote: p.isFootnote,
      }
    } else {
      this.currentPassage = null
    }
  }

  private flushParent(): void {
    if (this.chunks.length <= this.currentParentFirstChunk) return

    const lastChunkOrdinal = this.chunks.length - 1
    this.parents.push({
      id: `${this.documentId}:p:${this.currentParentOrdinal}`,
      documentId: this.documentId,
      ordinal: this.currentParentOrdinal,
      firstChunkOrdinal: this.currentParentFirstChunk,
      lastChunkOrdinal,
      breadcrumb: [...this.currentParentBreadcrumb],
      tokenEstimate: this.currentParentTokens,
    })

    this.currentParentOrdinal++
    this.currentParentTokens = 0
    this.currentParentFirstChunk = this.chunks.length
  }

  finish(): ChunkedBookResult {
    this.flushPassage(false)
    this.flushParent()

    // Post-pass: merge trailing/small passages (< CHUNK_MIN_TOKENS) into previous sibling in same section
    const merged: RagChunkRecord[] = []
    for (const chunk of this.chunks) {
      const prev = merged[merged.length - 1]
      const sameSection =
        prev &&
        prev.parentOrdinal === chunk.parentOrdinal &&
        prev.breadcrumb.join('\u0000') === chunk.breadcrumb.join('\u0000') &&
        (this.format !== 'epub' || prev.locator.spineIndex === chunk.locator.spineIndex)

      if (
        prev &&
        sameSection &&
        chunk.tokenEstimate < CHUNK_MIN_TOKENS &&
        prev.tokenEstimate + chunk.tokenEstimate <= CHUNK_MAX_TOKENS
      ) {
        prev.text = `${prev.text}\n\n${chunk.text}`
        prev.tokenEstimate = estimateTokens(prev.text)
        for (const k of chunk.kinds) {
          if (!prev.kinds.includes(k)) prev.kinds.push(k)
        }
        if (
          prev.locator.kind === 'pdf' &&
          (chunk.locator.pageEnd || chunk.locator.page) &&
          prev.locator.page
        ) {
          const endPage = chunk.locator.pageEnd || chunk.locator.page!
          if (endPage > prev.locator.page) prev.locator.pageEnd = endPage
        }
      } else {
        merged.push(chunk)
      }
    }

    // Re-index contiguous ordinals, offsets, and positionRatio
    let charOffset = 0
    for (let i = 0; i < merged.length; i++) {
      const c = merged[i]
      c.ordinal = i
      c.id = `${this.documentId}:c:${i}`
      c.charStart = charOffset
      charOffset += c.text.length
      c.charEnd = charOffset
    }

    const totalChars = charOffset
    for (const c of merged) {
      c.locator.positionRatio = totalChars > 0 ? Number((c.charStart / totalChars).toFixed(6)) : 0
    }

    // Rebuild parent ranges accurately after post-pass merges
    const rebuiltParents: RagParentRecord[] = []
    let pStart = 0
    let pOrd = 0
    for (let i = 0; i < merged.length; i++) {
      const isLast = i === merged.length - 1
      const nextDiffers = !isLast && merged[i + 1].parentOrdinal !== merged[i].parentOrdinal
      if (isLast || nextDiffers) {
        let pTokens = 0
        for (let j = pStart; j <= i; j++) {
          merged[j].parentOrdinal = pOrd
          pTokens += merged[j].tokenEstimate
        }
        rebuiltParents.push({
          id: `${this.documentId}:p:${pOrd}`,
          documentId: this.documentId,
          ordinal: pOrd,
          firstChunkOrdinal: pStart,
          lastChunkOrdinal: i,
          breadcrumb: [...merged[pStart].breadcrumb],
          tokenEstimate: pTokens,
        })
        pOrd++
        pStart = i + 1
      }
    }

    // Update unit chunk ordinal ranges
    for (const u of this.units) {
      let first = -1
      let last = -1
      for (const c of merged) {
        const match =
          this.format === 'epub'
            ? c.locator.spineIndex === u.index
            : c.locator.page === u.index + 1
        if (match) {
          if (first === -1) first = c.ordinal
          last = c.ordinal
        }
      }
      u.firstChunkOrdinal = first
      u.lastChunkOrdinal = last
    }

    this.chunks = merged
    this.parents = rebuiltParents

    return {
      chunks: merged,
      parents: rebuiltParents,
      units: this.units,
      totalChars,
    }
  }
}

export function chunkBookUnits(
  documentId: string,
  bookTitle: string,
  format: 'epub' | 'pdf',
  entries: Array<{ unit: RagUnitInput; blocks: Block[] }>,
): ChunkedBookResult {
  const chunker = new IncrementalChunker(documentId, bookTitle, format)
  for (const entry of entries) {
    chunker.appendUnit(entry.unit, entry.blocks)
  }
  return chunker.finish()
}
