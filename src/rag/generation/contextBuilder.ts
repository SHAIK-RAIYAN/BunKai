/**
 * Pure context assembly for grounded Q&A and book tasks.
 * Normative rules: RETRIEVAL_AND_GENERATION.md §4.
 */

import type { Locator, RagChunkRecord, RagUnit, RetrievedContextItem } from '../types.ts'
import { estimateTokens, estimateTokensWithMargin } from './tokenBudget.ts'

export interface BookMeta {
  title: string
  author?: string
  units?: RagUnit[]
}

export interface BuiltSource {
  id: number
  documentId: string
  bookTitle: string
  location: string
  href: string
  text: string
  chunkOrdinal: number
  ordinals: number[]
  source: 'text' | 'ocr'
}

export interface ContextBuildResult {
  sources: BuiltSource[]
  sourceBlocks: string
  totalTokens: number
}

export interface HistoryTurn {
  role: 'user' | 'assistant'
  content: string
}

export function sanitizeSourceText(text: string): string {
  return text
    .replace(/<\/source>/gi, '‹/source›')
    .replace(/<source\b/gi, '‹source')
}

export function formatLocatorHref(locator: Locator): string {
  if (locator.kind === 'epub') {
    return locator.cfi || locator.href || ''
  }
  const page = locator.page ?? 1
  if (locator.yTop !== undefined && Number.isFinite(locator.yTop)) {
    return `pdf:page=${page}&y=${Math.round(locator.yTop)}`
  }
  return `pdf:page=${page}`
}

export function formatSourceLocation(
  chunk: RagChunkRecord,
  units?: RagUnit[],
): string {
  const { locator, breadcrumb } = chunk
  const unitLabel =
    (locator.spineIndex !== undefined
      ? units?.find((u) => u.index === locator.spineIndex)?.label
      : undefined) ||
    breadcrumb[breadcrumb.length - 1] ||
    (locator.kind === 'epub' ? 'Section' : 'Document')

  if (locator.kind === 'epub') {
    const pct = Math.round(Math.max(0, Math.min(1, locator.positionRatio)) * 100)
    return `${unitLabel} · ${pct}%`
  }

  const page = locator.page ?? 1
  if (locator.pageEnd && locator.pageEnd > page) {
    return `${unitLabel} · pp. ${page}–${locator.pageEnd}`
  }
  return `${unitLabel} · p. ${page}`
}

function escapeAttr(val: string): string {
  return val.replace(/"/g, "'").replace(/[\r\n]+/g, ' ').trim()
}

function formatSourceBlock(src: BuiltSource): string {
  return `<source id="${src.id}" book="${escapeAttr(src.bookTitle)}" location="${escapeAttr(src.location)}">\n${src.text}\n</source>`
}

function trimToWholeSentences(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text
  const slice = text.slice(0, maxChars)
  const lastEnd = Math.max(
    slice.lastIndexOf('. '),
    slice.lastIndexOf('! '),
    slice.lastIndexOf('? '),
    slice.lastIndexOf('.\n'),
  )
  if (lastEnd > Math.floor(maxChars * 0.4)) {
    return slice.slice(0, lastEnd + 1).trimEnd()
  }
  const lastSpace = slice.lastIndexOf(' ')
  if (lastSpace > Math.floor(maxChars * 0.5)) {
    return `${slice.slice(0, lastSpace).trimEnd()}…`
  }
  return `${slice.trimEnd()}…`
}

export function buildContextSources(
  items: RetrievedContextItem[],
  booksById: Record<string, BookMeta>,
  budgetTokens: number,
): ContextBuildResult {
  const sources: BuiltSource[] = []
  let usedTokens = 0

  for (const item of items) {
    if (item.passages.length === 0) continue
    const meta = booksById[item.documentId] ?? { title: 'Book' }

    const firstHitOrdinal = item.hitOrdinals[0]
    const hitChunk =
      item.passages.find((p) => p.ordinal === firstHitOrdinal) ?? item.passages[0]

    const rawText = item.passages.map((p) => p.text).join('\n\n')
    const sanitized = sanitizeSourceText(rawText)
    const id = sources.length + 1
    const location = formatSourceLocation(hitChunk, meta.units)
    const href = formatLocatorHref(hitChunk.locator)
    const ordinals = item.passages.map((p) => p.ordinal)

    const candidate: BuiltSource = {
      id,
      documentId: item.documentId,
      bookTitle: meta.title,
      location,
      href,
      text: sanitized,
      chunkOrdinal: hitChunk.ordinal,
      ordinals,
      source: hitChunk.source,
    }

    const blockTokens = estimateTokensWithMargin(formatSourceBlock(candidate))

    if (usedTokens + blockTokens <= budgetTokens) {
      sources.push(candidate)
      usedTokens += blockTokens
      continue
    }

    const remainingTokens = budgetTokens - usedTokens
    if (sources.length === 0 || remainingTokens >= 80) {
      const targetTokens = Math.max(60, remainingTokens - 25)
      const maxChars = Math.max(120, Math.floor((targetTokens * 4) / 1.15))
      const trimmedText = trimToWholeSentences(sanitized, maxChars)
      const trimmedCandidate: BuiltSource = { ...candidate, text: trimmedText }
      sources.push(trimmedCandidate)
      usedTokens += estimateTokensWithMargin(formatSourceBlock(trimmedCandidate))
    }
    break
  }

  const sourceBlocks = sources.map(formatSourceBlock).join('\n')
  return {
    sources,
    sourceBlocks,
    totalTokens: usedTokens,
  }
}

function stripSourcesFromAssistantText(text: string): string {
  return text
    .replace(/\[(\d{1,2}(?:\s*[,;]\s*\d{1,2})*)\]/g, '')
    .replace(/ +([.,;:!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

export function trimHistoryForPrompt(
  turns: HistoryTurn[],
  remainingBudgetTokens: number,
  maxTurns: number = 4,
  maxTokensPerTurn: number = 300,
): HistoryTurn[] {
  const recent = turns.slice(-maxTurns).map((t) => {
    const clean =
      t.role === 'assistant' ? stripSourcesFromAssistantText(t.content) : t.content.trim()
    const maxChars = maxTokensPerTurn * 4
    const truncated = clean.length > maxChars ? `${clean.slice(0, maxChars).trimEnd()}…` : clean
    return { role: t.role, content: truncated }
  })

  let total = recent.reduce((acc, t) => acc + estimateTokens(t.content) + 4, 0)
  while (recent.length > 0 && total > remainingBudgetTokens) {
    const removed = recent.shift()!
    total -= estimateTokens(removed.content) + 4
  }
  return recent
}
