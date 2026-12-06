/**
 * Hybrid retriever: BM25+ lexical + brute-force vector + RRF fusion +
 * scope/spoiler filters + relevance gate + diversity cap + small-to-big parent expansion.
 * Pure orchestration with injected dependencies for testability.
 * Normative rules: RETRIEVAL_AND_GENERATION.md §3 & §10.
 */

import type MiniSearch from 'minisearch'
import {
  FINAL_TOP_K,
  LEXICAL_TOP_N,
  MIN_VECTOR_SIM_FLOOR,
  PARENT_MAX_TOKENS,
  RRF_K,
  VECTOR_TOP_N,
} from '../config.ts'
import type {
  RagChunkRecord,
  RagDocRecord,
  RagParentRecord,
  RetrievedContextItem,
  SearchRequest,
  SearchResult,
} from '../types.ts'
import { fuseRRF, type RankedListInput } from './fusion.ts'
import {
  normalizeTerm,
  searchLexicalIndex,
  tokenizeForSearch,
  type LexicalDoc,
} from './lexicalIndex.ts'
import { topK, type VectorShard } from './vectorIndex.ts'

export interface RetrieverDeps {
  getDocRecord: (documentId: string) => Promise<RagDocRecord | null>
  getVectorsFor: (documentId: string) => Promise<VectorShard | null>
  getLexicalFor: (documentId: string) => Promise<MiniSearch<LexicalDoc> | null>
  getPassages: (
    documentId: string,
    fromOrdinal: number,
    toOrdinal: number,
  ) => Promise<RagChunkRecord[]>
  getParent: (documentId: string, parentOrdinal: number) => Promise<RagParentRecord | null>
  embedQuery: (text: string) => Promise<Float32Array | null>
}

function buildOrdinalFilter(
  documentId: string,
  doc: RagDocRecord,
  filters?: SearchRequest['filters'],
  allChunks?: RagChunkRecord[],
): ((ordinal: number) => boolean) | undefined {
  if (!filters) return undefined

  const unitRangeEntry = filters.unitRange?.find((f) => f.documentId === documentId)
  const unitIndexEntry = filters.unitIndex?.find((f) => f.documentId === documentId)
  const pageRangeEntry = filters.pageRange?.find((f) => f.documentId === documentId)

  if (!unitRangeEntry && !unitIndexEntry && !pageRangeEntry) {
    return undefined
  }

  let allowedOrdinals: Set<number> | null = null

  if (unitRangeEntry) {
    const maxAllowed = new Set<number>()
    for (const u of doc.units) {
      if (u.index <= unitRangeEntry.maxUnitIndex && u.firstChunkOrdinal >= 0) {
        for (let o = u.firstChunkOrdinal; o <= u.lastChunkOrdinal; o++) {
          maxAllowed.add(o)
        }
      }
    }
    allowedOrdinals = maxAllowed
  }

  if (unitIndexEntry) {
    const unitSet = new Set<number>()
    for (const u of doc.units) {
      if (u.index === unitIndexEntry.unitIndex && u.firstChunkOrdinal >= 0) {
        for (let o = u.firstChunkOrdinal; o <= u.lastChunkOrdinal; o++) {
          unitSet.add(o)
        }
      }
    }
    allowedOrdinals = allowedOrdinals
      ? new Set([...allowedOrdinals].filter((o) => unitSet.has(o)))
      : unitSet
  }

  if (pageRangeEntry && allChunks) {
    const pageSet = new Set<number>()
    for (const c of allChunks) {
      const pStart = c.locator.page ?? 0
      const pEnd = c.locator.pageEnd ?? pStart
      if (pStart > 0 && pEnd >= pageRangeEntry.from && pStart <= pageRangeEntry.to) {
        pageSet.add(c.ordinal)
      }
    }
    allowedOrdinals = allowedOrdinals
      ? new Set([...allowedOrdinals].filter((o) => pageSet.has(o)))
      : pageSet
  }

  if (!allowedOrdinals) return undefined
  const finalSet = allowedOrdinals
  return (ordinal: number) => finalSet.has(ordinal)
}

function countMatchedQueryTerms(query: string, chunkText: string): number {
  const qTerms = new Set(
    tokenizeForSearch(query)
      .map((t) => normalizeTerm(t, true))
      .filter((t): t is string => typeof t === 'string'),
  )
  if (qTerms.size === 0) return 0

  const cTerms = new Set(
    tokenizeForSearch(chunkText)
      .map((t) => normalizeTerm(t, true))
      .filter((t): t is string => typeof t === 'string'),
  )

  let matched = 0
  for (const qt of qTerms) {
    if (cTerms.has(qt)) matched++
  }
  return matched
}

function trimParentPassagesToBudget(
  passages: RagChunkRecord[],
  hitOrdinals: number[],
  maxTokens: number,
): RagChunkRecord[] {
  if (passages.length === 0) return []
  const hitSet = new Set(hitOrdinals)
  const totalTokens = passages.reduce((s, p) => s + p.tokenEstimate, 0)
  if (totalTokens <= maxTokens) return passages

  // Find center of hits
  const hitIndices = passages
    .map((p, i) => (hitSet.has(p.ordinal) ? i : -1))
    .filter((i) => i >= 0)
  const firstHit = hitIndices[0] ?? 0
  const lastHit = hitIndices[hitIndices.length - 1] ?? 0

  let left = firstHit
  let right = firstHit
  let used = passages[firstHit].tokenEstimate

  // Expand around hits, prioritizing remaining hit passages first
  while (left > 0 || right < passages.length - 1) {
    const canLeft = left > 0
    const canRight = right < passages.length - 1
    if (!canLeft && !canRight) break

    let pickRight = false
    if (canRight && right < lastHit) {
      pickRight = true
    } else if (canLeft && canRight) {
      pickRight = right - firstHit <= firstHit - left
    } else if (canRight) {
      pickRight = true
    }

    if (pickRight) {
      const nextTokens = passages[right + 1].tokenEstimate
      if (used + nextTokens > maxTokens) break
      right++
      used += nextTokens
    } else {
      const prevTokens = passages[left - 1].tokenEstimate
      if (used + prevTokens > maxTokens) break
      left--
      used += prevTokens
    }
  }

  return passages.slice(left, right + 1)
}

export async function runHybridRetrieval(
  req: SearchRequest,
  deps: RetrieverDeps,
): Promise<SearchResult> {
  const tStart = performance.now()
  const k = req.k ?? FINAL_TOP_K
  const documentIds = req.documentIds.slice(0, 10)
  const isMultiBook = documentIds.length > 1

  const vectorQueryText = req.focusText
    ? `${req.query}\n${req.focusText.slice(0, 600)}`
    : req.query

  const queryVec = await deps.embedQuery(vectorQueryText)

  const lists: RankedListInput[] = []
  let lexicalMs = 0
  let vectorMs = 0

  for (const docId of documentIds) {
    const doc = await deps.getDocRecord(docId)
    if (!doc) continue

    const needPageFilter = Boolean(req.filters?.pageRange?.some((f) => f.documentId === docId))
    const allChunksForPage = needPageFilter
      ? await deps.getPassages(docId, 0, Math.max(0, doc.chunkCount - 1))
      : undefined

    const allow = buildOrdinalFilter(docId, doc, req.filters, allChunksForPage)

    // Vector search (skip if outdated or no vector shard/query vector)
    const tVec0 = performance.now()
    if (queryVec && doc.status !== 'outdated') {
      const shard = await deps.getVectorsFor(docId)
      if (shard) {
        const vHits = topK(shard, queryVec, VECTOR_TOP_N, allow)
        if (vHits.length > 0) {
          lists.push({
            kind: 'vector',
            items: vHits.map((h) => ({
              documentId: docId,
              ordinal: h.ordinal,
              vectorScore: h.score,
            })),
          })
        }
      }
    }
    vectorMs += performance.now() - tVec0

    // Lexical search
    const tLex0 = performance.now()
    const lexIndex = await deps.getLexicalFor(docId)
    if (lexIndex) {
      const lHits = searchLexicalIndex(lexIndex, req.query, LEXICAL_TOP_N, allow)
      if (lHits.length > 0) {
        lists.push({
          kind: 'lexical',
          items: lHits.map((h) => ({
            documentId: docId,
            ordinal: h.ordinal,
          })),
        })
      }
    }
    lexicalMs += performance.now() - tLex0
  }

  const fused = fuseRRF(lists, RRF_K)
  if (fused.length === 0) {
    return {
      items: [],
      relevance: 'none',
      diagnostics: {
        lexicalMs: Math.round(lexicalMs),
        vectorMs: Math.round(vectorMs),
        totalMs: Math.round(performance.now() - tStart),
        candidates: 0,
      },
    }
  }

  // Diversity cap: <= 3 passages per parent, and <= 4 items per book in multi-book mode
  const parentCounts = new Map<string, number>()
  const bookCounts = new Map<string, number>()
  const selected: typeof fused = []

  // Fetch chunks for selected top candidates
  const chunkLookup = new Map<string, RagChunkRecord>()
  for (const cand of fused) {
    if (selected.length >= k) break
    const chunkArr = await deps.getPassages(cand.documentId, cand.ordinal, cand.ordinal)
    const chunk = chunkArr[0]
    if (!chunk) continue
    chunkLookup.set(`${cand.documentId}\u0000${cand.ordinal}`, chunk)

    const parentKey = `${cand.documentId}\u0000${chunk.parentOrdinal}`
    const pCount = parentCounts.get(parentKey) || 0
    if (pCount >= 3) continue

    if (isMultiBook) {
      const bCount = bookCounts.get(cand.documentId) || 0
      if (bCount >= 4) continue
      bookCounts.set(cand.documentId, bCount + 1)
    }

    parentCounts.set(parentKey, pCount + 1)
    selected.push(cand)
  }

  if (selected.length === 0) {
    return {
      items: [],
      relevance: 'none',
      diagnostics: {
        lexicalMs: Math.round(lexicalMs),
        vectorMs: Math.round(vectorMs),
        totalMs: Math.round(performance.now() - tStart),
        candidates: fused.length,
      },
    }
  }

  // Relevance gate
  const best = selected[0]
  const bestVec = best.vectorScore ?? 0
  const inLexTop10 = best.lexicalRank !== undefined && best.lexicalRank <= 10
  const bestChunk = chunkLookup.get(`${best.documentId}\u0000${best.ordinal}`)
  const matchedTerms = bestChunk ? countMatchedQueryTerms(req.query, bestChunk.text) : 0

  let relevance: 'good' | 'weak' | 'none' = 'good'
  if (bestVec < MIN_VECTOR_SIM_FLOOR && !inLexTop10) {
    relevance = 'none'
  } else if (bestVec < MIN_VECTOR_SIM_FLOOR + 0.1 && matchedTerms < 2) {
    relevance = 'weak'
  }

  // Parent expansion (small-to-big), grouping by (documentId, parentOrdinal)
  const grouped = new Map<
    string,
    { documentId: string; parentOrdinal: number; hitOrdinals: number[]; score: number }
  >()

  for (const cand of selected) {
    const chunk = chunkLookup.get(`${cand.documentId}\u0000${cand.ordinal}`)!
    const key = `${cand.documentId}\u0000${chunk.parentOrdinal}`
    let g = grouped.get(key)
    if (!g) {
      g = {
        documentId: cand.documentId,
        parentOrdinal: chunk.parentOrdinal,
        hitOrdinals: [],
        score: cand.score,
      }
      grouped.set(key, g)
    }
    g.hitOrdinals.push(cand.ordinal)
    g.score = Math.max(g.score, cand.score)
  }

  const items: RetrievedContextItem[] = []
  for (const g of grouped.values()) {
    const parent = await deps.getParent(g.documentId, g.parentOrdinal)
    let passages: RagChunkRecord[]
    if (parent) {
      passages = await deps.getPassages(
        g.documentId,
        parent.firstChunkOrdinal,
        parent.lastChunkOrdinal,
      )
    } else {
      const minOrd = Math.min(...g.hitOrdinals)
      const maxOrd = Math.max(...g.hitOrdinals)
      passages = await deps.getPassages(g.documentId, minOrd, maxOrd)
    }

    const trimmed = trimParentPassagesToBudget(passages, g.hitOrdinals, PARENT_MAX_TOKENS)
    const tokenEstimate = trimmed.reduce((sum, p) => sum + p.tokenEstimate, 0)

    items.push({
      documentId: g.documentId,
      parentOrdinal: g.parentOrdinal,
      passages: trimmed,
      hitOrdinals: [...g.hitOrdinals].sort((a, b) => a - b),
      score: g.score,
      tokenEstimate,
    })
  }

  items.sort((a, b) => b.score - a.score)

  return {
    items,
    relevance,
    diagnostics: {
      lexicalMs: Math.round(lexicalMs),
      vectorMs: Math.round(vectorMs),
      totalMs: Math.round(performance.now() - tStart),
      candidates: fused.length,
    },
  }
}
