/**
 * Compare X and Y task: detects comparison queries, retrieves for X and Y separately,
 * merges/dedupes sources, and generates a cited comparison.
 * Normative rules: RETRIEVAL_AND_GENERATION.md §7.4.
 */

import type { RetrievedContextItem, SearchRequest, SearchResult } from '../types.ts'

export function detectCompareSubjects(question: string): [string, string] | null {
  const trimmed = question.trim().replace(/[?!.]+$/, '')

  const m1 = trimmed.match(/^(?:please\s+)?compare\s+(.+?)\s+(?:and|with|to)\s+(.+)$/i)
  if (m1) return [m1[1].trim(), m1[2].trim()]

  const m2 = trimmed.match(/^(?:what(?:'s| is) the )?difference(?:s)? between\s+(.+?)\s+and\s+(.+)$/i)
  if (m2) return [m2[1].trim(), m2[2].trim()]

  const m3 = trimmed.match(/^(.+?)\s+vs\.?\s+(.+)$/i)
  if (m3) return [m3[1].trim(), m3[2].trim()]

  return null
}

export async function retrieveForCompare(
  subjectA: string,
  subjectB: string,
  documentIds: string[],
  searchFn: (req: SearchRequest) => Promise<SearchResult>,
  filters?: SearchRequest['filters'],
): Promise<RetrievedContextItem[]> {
  const [resA, resB] = await Promise.all([
    searchFn({ query: subjectA, documentIds, filters, k: 5 }),
    searchFn({ query: subjectB, documentIds, filters, k: 5 }),
  ])

  const merged: RetrievedContextItem[] = []
  const seen = new Set<string>()
  for (const item of [...resA.items, ...resB.items]) {
    const key = `${item.documentId}:${item.parentOrdinal}`
    if (seen.has(key)) continue
    seen.add(key)
    merged.push(item)
  }
  return merged
}

export function buildComparePrompt(subjectA: string, subjectB: string): string {
  return `Compare ${subjectA} and ${subjectB} using only the sources. Use a short table or two lists, then a one-paragraph conclusion. Cite every point.`
}
