/**
 * Pure Reciprocal Rank Fusion (RRF) for combining BM25 and vector ranked lists.
 * Normative rules: RETRIEVAL_AND_GENERATION.md §3.1.
 */

import { RRF_K } from '../config.ts'

export interface FusionCandidate {
  documentId: string
  ordinal: number
  vectorScore?: number
}

export interface FusedCandidate {
  documentId: string
  ordinal: number
  score: number
  vectorScore?: number
  lexicalRank?: number
  vectorRank?: number
}

export interface RankedListInput {
  kind: 'lexical' | 'vector'
  items: FusionCandidate[]
}

export function fuseRRF(
  lists: RankedListInput[],
  k = RRF_K,
): FusedCandidate[] {
  const byKey = new Map<string, FusedCandidate>()

  for (const list of lists) {
    for (let idx = 0; idx < list.items.length; idx++) {
      const item = list.items[idx]
      const rank = idx + 1 // 1-based rank
      const key = `${item.documentId}\u0000${item.ordinal}`

      let entry = byKey.get(key)
      if (!entry) {
        entry = {
          documentId: item.documentId,
          ordinal: item.ordinal,
          score: 0,
        }
        byKey.set(key, entry)
      }

      entry.score += 1 / (k + rank)

      if (list.kind === 'vector') {
        if (entry.vectorRank === undefined || rank < entry.vectorRank) {
          entry.vectorRank = rank
        }
        if (item.vectorScore !== undefined) {
          entry.vectorScore =
            entry.vectorScore === undefined
              ? item.vectorScore
              : Math.max(entry.vectorScore, item.vectorScore)
        }
      } else {
        if (entry.lexicalRank === undefined || rank < entry.lexicalRank) {
          entry.lexicalRank = rank
        }
      }
    }
  }

  return Array.from(byKey.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    const va = a.vectorScore ?? -Infinity
    const vb = b.vectorScore ?? -Infinity
    if (vb !== va) return vb - va
    return a.ordinal - b.ordinal
  })
}
