/**
 * Chapter Summary and Recap So Far tasks (map-reduce with rag_summaries caching).
 * Normative rules: RETRIEVAL_AND_GENERATION.md §7.1 & §7.2.
 */

import { getChunksRange, getRagDoc, getRagSummary, putRagSummary } from '../db/ragDb.ts'
import { parseAndVerifyCitations } from '../generation/citations.ts'
import {
  buildContextSources,
  type BookMeta,
  type BuiltSource,
} from '../generation/contextBuilder.ts'
import { contextBudgetTokens } from '../generation/tokenBudget.ts'
import type { ResolvedModelSelection } from '../providers/types.ts'
import type {
  AnswerStyle,
  Citation,
  RagChunkRecord,
  RetrievedContextItem,
} from '../types.ts'

export interface SummarizeProgress {
  done: number
  total: number
  label: string
}

export interface TaskTextResult {
  content: string
  citations: Citation[]
  cached: boolean
  note?: string
}

export function remapLocalCitations(
  text: string,
  localToGlobal: Map<number, number>,
): string {
  return text.replace(/\[(\d{1,2}(?:\s*[,;]\s*\d{1,2})*)\]/g, (_full, inner: string) => {
    const nums = inner
      .split(/[,;]/)
      .map((s) => Number.parseInt(s.trim(), 10))
      .filter((n) => Number.isFinite(n))
    const mapped = nums
      .map((n) => localToGlobal.get(n) ?? n)
      .map((n) => `[${n}]`)
      .join('')
    return mapped || _full
  })
}

function chunksToItems(chunks: RagChunkRecord[]): RetrievedContextItem[] {
  return chunks.map((c) => ({
    documentId: c.documentId,
    parentOrdinal: c.parentOrdinal,
    passages: [c],
    hitOrdinals: [c.ordinal],
    score: 1,
    tokenEstimate: c.tokenEstimate,
  }))
}

function groupPassagesByTokenBudget(
  chunks: RagChunkRecord[],
  mapBudgetTokens: number,
): RagChunkRecord[][] {
  const groups: RagChunkRecord[][] = []
  let current: RagChunkRecord[] = []
  let tokens = 0

  for (const ch of chunks) {
    if (current.length > 0 && tokens + ch.tokenEstimate > mapBudgetTokens) {
      groups.push(current)
      current = []
      tokens = 0
    }
    current.push(ch)
    tokens += ch.tokenEstimate
  }
  if (current.length > 0) groups.push(current)
  return groups
}

async function getUnitChunks(documentId: string, unitIndex: number): Promise<{
  unitLabel: string
  chunks: RagChunkRecord[]
  bookMeta: BookMeta
}> {
  const doc = await getRagDoc(documentId)
  if (!doc) throw new Error('Book index not found.')
  const unit = doc.units.find((u) => u.index === unitIndex)
  if (!unit || unit.firstChunkOrdinal < 0) {
    throw new Error('Selected chapter has no indexed passages.')
  }
  const chunks = await getChunksRange(
    documentId,
    unit.firstChunkOrdinal,
    unit.lastChunkOrdinal,
  )
  return {
    unitLabel: unit.label,
    chunks,
    bookMeta: { title: doc.title, author: doc.author, units: doc.units },
  }
}

export async function summarizeUnit(opts: {
  documentId: string
  unitIndex: number
  style: AnswerStyle
  selection: ResolvedModelSelection
  signal: AbortSignal
  onProgress?: (p: SummarizeProgress) => void
}): Promise<TaskTextResult> {
  const { documentId, unitIndex, style, selection, signal, onProgress } = opts
  const modelKey = `${selection.provider.id}:${selection.modelId}`
  const cacheId = `${documentId}:unit:${unitIndex}:${modelKey}:${style}`

  const cached = await getRagSummary(cacheId)
  if (cached) {
    return { content: cached.content, citations: cached.citations, cached: true }
  }

  const { unitLabel, chunks, bookMeta } = await getUnitChunks(documentId, unitIndex)
  const totalTokens = chunks.reduce((sum, c) => sum + c.tokenEstimate, 0)
  const isLocal = selection.provider.adapter === 'webllm' || selection.provider.adapter === 'chrome-prompt'
  const singleBudget = isLocal ? 1400 : 6000
  const apiKey = await selection.credentials()
  const booksById = { [documentId]: bookMeta }

  const globalBuilt = buildContextSources(chunksToItems(chunks), booksById, 24000)

  if (totalTokens <= singleBudget) {
    const built = buildContextSources(chunksToItems(chunks), booksById, singleBudget)
    onProgress?.({ done: 1, total: 1, label: `Summarizing ${unitLabel}` })
    const raw = await selection.adapter.complete(
      {
        model: selection.modelId,
        messages: [
          {
            role: 'system',
            content:
              'Summarize the chapter using ONLY the numbered sources. Cite each point with [n]. Do not add outside facts.',
          },
          {
            role: 'user',
            content: `Chapter: ${unitLabel}\nStyle: ${style}\n\nSources:\n${built.sourceBlocks}`,
          },
        ],
        maxTokens: 700,
        temperature: 0.25,
      },
      signal,
      { provider: selection.provider, config: selection.config, apiKey },
    )
    const parsed = parseAndVerifyCitations(raw, built.sources)
    await putRagSummary({
      id: cacheId,
      documentId,
      kind: 'chapter-summary',
      scopeKey: `unit:${unitIndex}`,
      modelKey,
      style,
      content: parsed.cleanText,
      citations: parsed.citations,
      createdAt: Date.now(),
    })
    return { content: parsed.cleanText, citations: parsed.citations, cached: false }
  }

  const mapBudget = contextBudgetTokens(
    {
      adapterKind: selection.provider.adapter,
      providerId: selection.provider.id,
      modelId: selection.modelId,
      contextWindow: selection.contextWindow,
      maxContextBudgetTokens: selection.provider.limits?.maxContextBudgetTokens,
    },
    'summary-map',
  )
  const groups = groupPassagesByTokenBudget(chunks, mapBudget)
  const partials: string[] = new Array(groups.length)

  const mapGroup = async (groupIdx: number): Promise<void> => {
    const groupChunks = groups[groupIdx]
    const built = buildContextSources(chunksToItems(groupChunks), booksById, mapBudget + 200)
    const localToGlobal = new Map<number, number>()
    for (const s of built.sources) {
      const match = globalBuilt.sources.find((g) => g.chunkOrdinal === s.chunkOrdinal)
      if (match) localToGlobal.set(s.id, match.id)
    }

    onProgress?.({
      done: groupIdx + 1,
      total: groups.length + 1,
      label: `Summarizing part ${groupIdx + 1} of ${groups.length}`,
    })

    const mapReply = await selection.adapter.complete(
      {
        model: selection.modelId,
        messages: [
          {
            role: 'system',
            content:
              'Summarize the key events/ideas in these sources as 4–7 bullet points. Cite each bullet with [n]. Use only the sources.',
          },
          { role: 'user', content: built.sourceBlocks },
        ],
        maxTokens: 350,
        temperature: 0.2,
      },
      signal,
      { provider: selection.provider, config: selection.config, apiKey },
    )
    partials[groupIdx] = remapLocalCitations(mapReply, localToGlobal)
  }

  if (isLocal) {
    for (let i = 0; i < groups.length; i++) {
      await mapGroup(i)
    }
  } else {
    for (let i = 0; i < groups.length; i += 2) {
      const batch = [mapGroup(i)]
      if (i + 1 < groups.length) batch.push(mapGroup(i + 1))
      await Promise.all(batch)
    }
  }

  onProgress?.({
    done: groups.length + 1,
    total: groups.length + 1,
    label: 'Combining summary',
  })

  const reduced = await selection.adapter.complete(
    {
      model: selection.modelId,
      messages: [
        {
          role: 'system',
          content: `Combine these partial summaries into one ${style} summary of "${unitLabel}". Keep the citation numbers exactly as given. Do not add facts.`,
        },
        { role: 'user', content: partials.join('\n\n') },
      ],
      maxTokens: 700,
      temperature: 0.3,
    },
    signal,
    { provider: selection.provider, config: selection.config, apiKey },
  )

  const parsed = parseAndVerifyCitations(reduced, globalBuilt.sources)
  await putRagSummary({
    id: cacheId,
    documentId,
    kind: 'chapter-summary',
    scopeKey: `unit:${unitIndex}`,
    modelKey,
    style,
    content: parsed.cleanText,
    citations: parsed.citations,
    createdAt: Date.now(),
  })

  return { content: parsed.cleanText, citations: parsed.citations, cached: false }
}

export async function recapSoFar(opts: {
  documentId: string
  maxUnitIndex: number
  style: AnswerStyle
  selection: ResolvedModelSelection
  signal: AbortSignal
  onProgress?: (p: SummarizeProgress) => void
}): Promise<TaskTextResult> {
  const { documentId, maxUnitIndex, style, selection, signal, onProgress } = opts
  const doc = await getRagDoc(documentId)
  if (!doc) throw new Error('Book index not found.')

  const isLocal1B =
    selection.provider.adapter === 'webllm' && /(?:360m|1b)/i.test(selection.modelId)

  const eligibleUnits = doc.units.filter(
    (u) => u.index <= maxUnitIndex && u.firstChunkOrdinal >= 0,
  )
  const unitsToCover = isLocal1B ? eligibleUnits.slice(-5) : eligibleUnits
  const note =
    isLocal1B && eligibleUnits.length > 5
      ? `On-device 1B recap covers the last 5 sections (${unitsToCover[0]?.label} – ${unitsToCover[unitsToCover.length - 1]?.label}).`
      : undefined

  const modelKey = `${selection.provider.id}:${selection.modelId}`
  const cacheId = `${documentId}:recap:${maxUnitIndex}:${modelKey}:${style}`
  const cached = await getRagSummary(cacheId)
  if (cached) {
    return { content: cached.content, citations: cached.citations, cached: true, note }
  }

  const unitSummaries: string[] = []
  const allCitations: Citation[] = []
  const globalSources: BuiltSource[] = []

  for (let i = 0; i < unitsToCover.length; i++) {
    const u = unitsToCover[i]
    onProgress?.({
      done: i + 1,
      total: unitsToCover.length + 1,
      label: `Recapping ${u.label}`,
    })
    const res = await summarizeUnit({
      documentId,
      unitIndex: u.index,
      style: 'concise',
      selection,
      signal,
    })
    const localToGlobal = new Map<number, number>()
    for (const c of res.citations) {
      const nextN = globalSources.length + 1
      localToGlobal.set(c.n, nextN)
      globalSources.push({
        id: nextN,
        documentId: c.documentId,
        bookTitle: c.bookTitle,
        location: c.label,
        href: c.href,
        text: c.snippet,
        chunkOrdinal: c.chunkOrdinal,
        ordinals: [c.chunkOrdinal],
        source: c.source,
      })
      allCitations.push({ ...c, n: nextN })
    }
    unitSummaries.push(`### ${u.label}\n${remapLocalCitations(res.content, localToGlobal)}`)
  }

  const apiKey = await selection.credentials()
  const reduced = await selection.adapter.complete(
    {
      model: selection.modelId,
      messages: [
        {
          role: 'system',
          content: `Combine these section summaries into one ${style} recap of "${doc.title}" up to the reader's position. Keep the citation numbers exactly as given. Do not add facts.`,
        },
        { role: 'user', content: unitSummaries.join('\n\n') },
      ],
      maxTokens: 700,
      temperature: 0.3,
    },
    signal,
    { provider: selection.provider, config: selection.config, apiKey },
  )

  const parsed = parseAndVerifyCitations(reduced, globalSources)
  await putRagSummary({
    id: cacheId,
    documentId,
    kind: 'recap',
    scopeKey: `upto:${maxUnitIndex}`,
    modelKey,
    style,
    content: parsed.cleanText,
    citations: parsed.citations,
    createdAt: Date.now(),
  })

  return {
    content: parsed.cleanText,
    citations: parsed.citations.length > 0 ? parsed.citations : allCitations.slice(0, 8),
    cached: false,
    note,
  }
}
