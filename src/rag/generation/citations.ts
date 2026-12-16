/**
 * Citation parsing, validation, snippet selection, and hallucination support check.
 * Normative rules: RETRIEVAL_AND_GENERATION.md §6.
 */

import { SUPPORT_OVERLAP_THRESHOLD } from '../config.ts'
import type { Citation } from '../types.ts'
import type { BuiltSource } from './contextBuilder.ts'

const CITATION_GROUP_RE = /\[(\d{1,2}(?:\s*[,;]\s*\d{1,2})*)\]/g

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'than', 'that', 'this',
  'these', 'those', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have',
  'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'can',
  'may', 'might', 'must', 'of', 'in', 'on', 'at', 'to', 'for', 'with', 'by',
  'from', 'as', 'into', 'about', 'like', 'over', 'after', 'before', 'between',
  'out', 'up', 'down', 'it', 'its', 'he', 'she', 'they', 'them', 'his', 'her',
  'their', 'we', 'you', 'i', 'not', 'no', 'so', 'very',
])

function extractContentTerms(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .normalize('NFKC')
    .match(/[\p{L}\p{N}]{2,}/gu)
  const out = new Set<string>()
  if (!tokens) return out
  for (const tok of tokens) {
    if (!STOPWORDS.has(tok)) {
      out.add(tok)
    }
  }
  return out
}

export function computeTermOverlap(sentence: string, sourceText: string): number {
  const sTerms = extractContentTerms(sentence)
  if (sTerms.size === 0) return 1
  const srcTerms = extractContentTerms(sourceText)
  let hits = 0
  for (const t of sTerms) {
    if (srcTerms.has(t)) hits++
  }
  return hits / sTerms.size
}

function buildSnippet(sourceText: string, sentence: string, maxLen: number = 220): string {
  const clean = sourceText.replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLen) return clean
  const sentences = clean.split(/(?<=[.!?])\s+/)
  const queryTerms = extractContentTerms(sentence)
  let best = sentences[0] || clean
  let bestScore = -1
  for (const s of sentences) {
    const terms = extractContentTerms(s)
    let score = 0
    for (const t of queryTerms) {
      if (terms.has(t)) score++
    }
    if (score > bestScore) {
      bestScore = score
      best = s
    }
  }
  return best.length <= maxLen ? best : `${best.slice(0, maxLen - 1).trimEnd()}…`
}

export interface ParsedCitationsResult {
  cleanText: string
  citations: Citation[]
  invalidCitationCount: number
  weakMajority: boolean
}

export function isNotFoundAnswer(text: string): { isNotFound: boolean; detail: string } {
  const trimmed = text.trim()
  const match = trimmed.match(/^NOT_FOUND\b(?:\s*[—–\-:]\s*|\s*\n+|\s+)?([\s\S]*)$/i)
  if (!match) {
    return { isNotFound: false, detail: '' }
  }
  return {
    isNotFound: true,
    detail: (match[1] ?? '').trim(),
  }
}

export function parseAndVerifyCitations(
  rawText: string,
  sources: BuiltSource[],
  overlapThreshold: number = SUPPORT_OVERLAP_THRESHOLD,
): ParsedCitationsResult {
  const maxId = sources.length
  const sourceById = new Map<number, BuiltSource>()
  for (const s of sources) {
    sourceById.set(s.id, s)
  }

  let invalidCitationCount = 0
  const citedIdsOrder: number[] = []
  const seenCited = new Set<number>()

  const cleanText = rawText
    .replace(CITATION_GROUP_RE, (_full, inner: string) => {
      const nums = inner
        .split(/[,;]/)
        .map((part) => Number.parseInt(part.trim(), 10))
        .filter((n) => Number.isFinite(n))

      const valid: number[] = []
      for (const n of nums) {
        if (n >= 1 && n <= maxId) {
          valid.push(n)
          if (!seenCited.has(n)) {
            seenCited.add(n)
            citedIdsOrder.push(n)
          }
        } else {
          invalidCitationCount++
        }
      }
      if (valid.length === 0) return ''
      return valid.map((n) => `[${n}]`).join('')
    })
    .replace(/ +([.,;:!?])/g, '$1')
    .replace(/ {2,}/g, ' ')

  const sentences = cleanText
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean)

  let citedSentenceCount = 0
  let weakSentenceCount = 0
  const supportBySourceId = new Map<number, 'strong' | 'weak'>()
  const bestSentenceBySourceId = new Map<number, string>()

  for (const sentence of sentences) {
    const idsInSentence: number[] = []
    sentence.replace(CITATION_GROUP_RE, (_m, inner: string) => {
      const n = Number.parseInt(inner.trim(), 10)
      if (n >= 1 && n <= maxId) idsInSentence.push(n)
      return _m
    })
    if (idsInSentence.length === 0) continue

    citedSentenceCount++
    const sentenceWithoutMarkers = sentence.replace(CITATION_GROUP_RE, '').trim()

    let anyStrongForSentence = false
    for (const id of idsInSentence) {
      const src = sourceById.get(id)
      if (!src) continue
      if (!bestSentenceBySourceId.has(id)) {
        bestSentenceBySourceId.set(id, sentenceWithoutMarkers)
      }
      const overlap = computeTermOverlap(sentenceWithoutMarkers, src.text)
      const level: 'strong' | 'weak' = overlap >= overlapThreshold ? 'strong' : 'weak'
      if (level === 'strong') {
        anyStrongForSentence = true
        supportBySourceId.set(id, 'strong')
      } else if (!supportBySourceId.has(id)) {
        supportBySourceId.set(id, 'weak')
      }
    }

    if (!anyStrongForSentence) {
      weakSentenceCount++
    }
  }

  const citations: Citation[] = citedIdsOrder.map((n) => {
    const src = sourceById.get(n)!
    return {
      n,
      documentId: src.documentId,
      bookTitle: src.bookTitle,
      label: src.location,
      href: src.href,
      snippet: buildSnippet(src.text, bestSentenceBySourceId.get(n) ?? ''),
      chunkOrdinal: src.chunkOrdinal,
      source: src.source,
      support: supportBySourceId.get(n) ?? 'weak',
    }
  })

  const weakMajority =
    citedSentenceCount > 0 && weakSentenceCount / citedSentenceCount > 0.5

  return {
    cleanText,
    citations,
    invalidCitationCount,
    weakMajority,
  }
}
