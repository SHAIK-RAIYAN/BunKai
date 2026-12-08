/**
 * Study Set generation (keyTerms, flashcards, quiz JSON) + Markdown & CSV export.
 * Normative rules: RETRIEVAL_AND_GENERATION.md §7.3.
 */

import { getChunksRange, getRagDoc } from '../db/ragDb.ts'
import { buildContextSources } from '../generation/contextBuilder.ts'
import { contextBudgetTokens } from '../generation/tokenBudget.ts'
import type { ResolvedModelSelection } from '../providers/types.ts'
import type { Citation, RetrievedContextItem } from '../types.ts'

export interface StudyKeyTerm {
  term: string
  definition: string
  source: number
}

export interface StudyFlashcard {
  q: string
  a: string
  source: number
}

export interface StudyQuizItem {
  question: string
  options: string[]
  answerIndex: number
  explanation: string
  source: number
}

export interface StudySetData {
  keyTerms: StudyKeyTerm[]
  flashcards: StudyFlashcard[]
  quiz: StudyQuizItem[]
}

export interface StudySetResult {
  unitLabel: string
  data: StudySetData
  citations: Citation[]
}

export function extractAndValidateStudySet(
  rawText: string,
  maxSourceId: number,
): StudySetData | null {
  const firstBrace = rawText.indexOf('{')
  const lastBrace = rawText.lastIndexOf('}')
  if (firstBrace === -1 || lastBrace <= firstBrace) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(rawText.slice(firstBrace, lastBrace + 1))
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object') return null
  const obj = parsed as Record<string, unknown>

  const validSource = (n: unknown): n is number =>
    typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= maxSourceId

  const keyTerms: StudyKeyTerm[] = Array.isArray(obj.keyTerms)
    ? obj.keyTerms.filter(
        (t): t is StudyKeyTerm =>
          Boolean(t) &&
          typeof t === 'object' &&
          typeof (t as StudyKeyTerm).term === 'string' &&
          Boolean((t as StudyKeyTerm).term.trim()) &&
          typeof (t as StudyKeyTerm).definition === 'string' &&
          Boolean((t as StudyKeyTerm).definition.trim()) &&
          validSource((t as StudyKeyTerm).source),
      )
    : []

  const flashcards: StudyFlashcard[] = Array.isArray(obj.flashcards)
    ? obj.flashcards.filter(
        (f): f is StudyFlashcard =>
          Boolean(f) &&
          typeof f === 'object' &&
          typeof (f as StudyFlashcard).q === 'string' &&
          Boolean((f as StudyFlashcard).q.trim()) &&
          typeof (f as StudyFlashcard).a === 'string' &&
          Boolean((f as StudyFlashcard).a.trim()) &&
          validSource((f as StudyFlashcard).source),
      )
    : []

  const quiz: StudyQuizItem[] = Array.isArray(obj.quiz)
    ? obj.quiz.filter(
        (q): q is StudyQuizItem =>
          Boolean(q) &&
          typeof q === 'object' &&
          typeof (q as StudyQuizItem).question === 'string' &&
          Boolean((q as StudyQuizItem).question.trim()) &&
          Array.isArray((q as StudyQuizItem).options) &&
          (q as StudyQuizItem).options.length >= 2 &&
          typeof (q as StudyQuizItem).answerIndex === 'number' &&
          (q as StudyQuizItem).answerIndex >= 0 &&
          (q as StudyQuizItem).answerIndex < (q as StudyQuizItem).options.length &&
          typeof (q as StudyQuizItem).explanation === 'string' &&
          validSource((q as StudyQuizItem).source),
      )
    : []

  const total = keyTerms.length + flashcards.length + quiz.length
  if (total < 3) return null
  return { keyTerms, flashcards, quiz }
}

export function exportStudySetMarkdown(title: string, set: StudySetData): string {
  const lines: string[] = [`# ${title}`, '']
  if (set.keyTerms.length > 0) {
    lines.push('## Key terms', '')
    for (const kt of set.keyTerms) {
      lines.push(`- **${kt.term}**: ${kt.definition} [${kt.source}]`)
    }
    lines.push('')
  }
  if (set.flashcards.length > 0) {
    lines.push('## Flashcards', '')
    for (const fc of set.flashcards) {
      lines.push(`- **Q:** ${fc.q}  \n  **A:** ${fc.a} [${fc.source}]`)
    }
    lines.push('')
  }
  if (set.quiz.length > 0) {
    lines.push('## Quiz', '')
    set.quiz.forEach((qz, i) => {
      lines.push(`${i + 1}. ${qz.question} [${qz.source}]`)
      qz.options.forEach((opt, idx) => {
        const mark = idx === qz.answerIndex ? '✓' : ' '
        lines.push(`   - [${mark}] ${opt}`)
      })
      lines.push(`   _Explanation:_ ${qz.explanation}`)
    })
    lines.push('')
  }
  return lines.join('\n')
}

function escapeCsvField(val: string): string {
  if (/[",\r\n]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`
  }
  return val
}

export function exportStudySetCsv(set: StudySetData): string {
  const rows = ['q,a,source']
  for (const fc of set.flashcards) {
    rows.push(
      `${escapeCsvField(fc.q)},${escapeCsvField(fc.a)},${fc.source}`,
    )
  }
  return rows.join('\n')
}

export async function generateStudySet(opts: {
  documentId: string
  unitIndex: number
  selection: ResolvedModelSelection
  signal: AbortSignal
}): Promise<StudySetResult> {
  const { documentId, unitIndex, selection, signal } = opts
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
  const items: RetrievedContextItem[] = chunks.map((c) => ({
    documentId,
    parentOrdinal: c.parentOrdinal,
    passages: [c],
    hitOrdinals: [c.ordinal],
    score: 1,
    tokenEstimate: c.tokenEstimate,
  }))

  const budget = contextBudgetTokens(
    {
      adapterKind: selection.provider.adapter,
      providerId: selection.provider.id,
      modelId: selection.modelId,
      contextWindow: selection.contextWindow,
      maxContextBudgetTokens: selection.provider.limits?.maxContextBudgetTokens,
    },
    'study',
  )

  const built = buildContextSources(
    items,
    { [documentId]: { title: doc.title, author: doc.author, units: doc.units } },
    budget,
  )

  const apiKey = await selection.credentials()
  const raw = await selection.adapter.complete(
    {
      model: selection.modelId,
      messages: [
        {
          role: 'system',
          content:
            'Create a study set using ONLY the numbered sources. Return strict JSON matching: {"keyTerms":[{"term":"string","definition":"string","source":1}],"flashcards":[{"q":"string","a":"string","source":1}],"quiz":[{"question":"string","options":["A","B","C","D"],"answerIndex":0,"explanation":"string","source":1}]}.',
        },
        { role: 'user', content: `Chapter: ${unit.label}\n\nSources:\n${built.sourceBlocks}` },
      ],
      maxTokens: 1200,
      temperature: 0.2,
      json: selection.provider.capabilities.jsonMode,
    },
    signal,
    { provider: selection.provider, config: selection.config, apiKey },
  )

  const validated = extractAndValidateStudySet(raw, built.sources.length)
  if (!validated) {
    throw new Error("Couldn't create a study set from this chapter.")
  }

  const citations: Citation[] = built.sources.map((s) => ({
    n: s.id,
    documentId: s.documentId,
    bookTitle: s.bookTitle,
    label: s.location,
    href: s.href,
    snippet: s.text.slice(0, 200),
    chunkOrdinal: s.chunkOrdinal,
    source: s.source,
    support: 'strong',
  }))

  return { unitLabel: unit.label, data: validated, citations }
}
