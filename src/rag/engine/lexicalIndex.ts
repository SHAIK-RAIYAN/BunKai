/**
 * Lexical BM25+ search index using MiniSearch 7.2.0.
 * Supports Unicode segmentation, CJK character bigrams, and English-only stopword filtering.
 * Normative rules: RETRIEVAL_AND_GENERATION.md §2.2.
 */

import MiniSearch from 'minisearch'
import type { RagChunkRecord } from '../types.ts'
import { normalizeForSearch } from '../ingest/textNormalize.ts'

const CJK_CHAR_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
const CJK_RUN_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+/gu
const FALLBACK_WORD_RE = /[\p{L}\p{N}_]+(?:['’][\p{L}]+)?/gu

const ENGLISH_STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'being', 'but', 'by',
  'can', 'could', 'did', 'do', 'does', 'doing', 'done', 'for', 'from', 'had',
  'has', 'have', 'having', 'he', 'her', 'here', 'hers', 'herself', 'him',
  'himself', 'his', 'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'itself',
  'just', 'me', 'more', 'most', 'my', 'myself', 'no', 'nor', 'not', 'now', 'of',
  'on', 'once', 'only', 'or', 'other', 'our', 'ours', 'ourselves', 'out', 'over',
  'own', 'same', 'she', 'should', 'so', 'some', 'such', 'than', 'that', 'the',
  'their', 'theirs', 'them', 'themselves', 'then', 'there', 'these', 'they',
  'this', 'those', 'through', 'to', 'too', 'under', 'until', 'up', 'very',
  'was', 'we', 'were', 'what', 'when', 'where', 'which', 'while', 'who', 'whom',
  'why', 'will', 'with', 'would', 'you', 'your', 'yours', 'yourself', 'yourselves',
])

export function tokenizeForSearch(text: string): string[] {
  const normalized = normalizeForSearch(text)
  const tokens: string[] = []

  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' })
    for (const seg of segmenter.segment(normalized)) {
      if (seg.isWordLike) {
        tokens.push(seg.segment)
      }
    }
  } else {
    const matches = normalized.match(FALLBACK_WORD_RE)
    if (matches) tokens.push(...matches)
  }

  // Emit CJK character bigrams in addition to segments
  const cjkRuns = normalized.match(CJK_RUN_RE)
  if (cjkRuns) {
    for (const run of cjkRuns) {
      const chars = Array.from(run)
      for (let i = 0; i < chars.length - 1; i++) {
        tokens.push(chars[i] + chars[i + 1])
      }
    }
  }

  return tokens
}

export function normalizeTerm(term: string, isEnglish = true): string | false {
  const clean = term
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019]/g, "'")

  if (!clean) return false

  const isDigit = /^\d+$/.test(clean)
  const hasCjk = CJK_CHAR_RE.test(clean)
  if (clean.length === 1 && !isDigit && !hasCjk) {
    return false
  }

  if (isEnglish && ENGLISH_STOPWORDS.has(clean)) {
    return false
  }

  return clean
}

export interface LexicalDoc {
  id: number
  text: string
  heading: string
}

export interface LexicalHit {
  ordinal: number
  score: number
}

export function isEnglishLang(lang?: string): boolean {
  if (!lang) return true
  return /^en(?:[-_]|$)/i.test(lang.trim())
}

export function createLexicalIndex(lang?: string): MiniSearch<LexicalDoc> {
  const english = isEnglishLang(lang)
  return new MiniSearch<LexicalDoc>({
    fields: ['text', 'heading'],
    storeFields: [],
    idField: 'id',
    tokenize: tokenizeForSearch,
    processTerm: (term) => normalizeTerm(term, english),
    searchOptions: {
      boost: { heading: 1.5 },
      prefix: (term) => term.length >= 4,
      fuzzy: (term) => (term.length >= 6 ? 0.15 : false),
      combineWith: 'OR',
    },
  })
}

export function buildLexicalIndexForChunks(
  chunks: RagChunkRecord[],
  lang?: string,
): MiniSearch<LexicalDoc> {
  const index = createLexicalIndex(lang)
  const docs: LexicalDoc[] = chunks.map((c) => ({
    id: c.ordinal,
    text: c.text,
    heading: c.breadcrumb.slice(1).join(' '),
  }))
  index.addAll(docs)
  return index
}

export function searchLexicalIndex(
  index: MiniSearch<LexicalDoc>,
  query: string,
  topN: number,
  allowOrdinal?: (ordinal: number) => boolean,
): LexicalHit[] {
  const results = index.search(query, {
    filter: allowOrdinal ? (res) => allowOrdinal(Number(res.id)) : undefined,
  })
  return results.slice(0, topN).map((r) => ({
    ordinal: Number(r.id),
    score: r.score,
  }))
}
