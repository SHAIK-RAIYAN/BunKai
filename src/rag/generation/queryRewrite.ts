/**
 * Standalone query rewriting for conversational follow-ups.
 * Normative rules: RETRIEVAL_AND_GENERATION.md §5.3.
 */

import type { ResolvedModelSelection } from '../providers/types.ts'
import type { HistoryTurn } from './contextBuilder.ts'
import { buildQueryRewriteMessages } from './prompts.ts'

function isSmallLocalModel(selection: ResolvedModelSelection): boolean {
  return (
    selection.provider.adapter === 'webllm' &&
    /(?:360m|1b)/i.test(selection.modelId)
  )
}

export async function rewriteQueryIfNeeded(opts: {
  question: string
  history: HistoryTurn[]
  selection: ResolvedModelSelection
  signal: AbortSignal
}): Promise<string> {
  const { question, history, selection, signal } = opts
  const trimmed = question.trim()
  if (history.length === 0) return trimmed

  if (isSmallLocalModel(selection)) {
    const prevUser = [...history].reverse().find((t) => t.role === 'user')?.content
    return prevUser ? `${prevUser.trim()} ${trimmed}`.slice(0, 300) : trimmed
  }

  try {
    const apiKey = await selection.credentials()
    const rewritten = await selection.adapter.complete(
      {
        model: selection.modelId,
        messages: buildQueryRewriteMessages(history, trimmed),
        maxTokens: 60,
        temperature: 0,
      },
      signal,
      {
        provider: selection.provider,
        config: selection.config,
        apiKey,
      },
    )
    const clean = rewritten.trim()
    if (!clean || clean.length > 300) {
      return trimmed
    }
    return clean
  } catch {
    return trimmed
  }
}
