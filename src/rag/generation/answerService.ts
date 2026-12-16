/**
 * End-to-end grounded Ask pipeline:
 * model validation -> thread/message persistence -> query rewrite -> retrieval
 * -> relevance gate -> context build -> stream with timeout/retry/fallback -> citations.
 * Normative flow: RETRIEVAL_AND_GENERATION.md §8.
 */

import {
  appendMessage,
  createThread,
} from '../chat/chatStore.ts'
import { getRagDoc } from '../db/ragDb.ts'
import { engineClient } from '../engine/engineClient.ts'
import { ProviderError, isFallbackEligible, withRetry } from '../providers/errors.ts'
import { resolveSelection } from '../providers/registry.ts'
import { loadAiSettings, type AiSettingsV1 } from '../providers/settings.ts'
import type { ResolvedModelSelection } from '../providers/types.ts'
import type { AskAction } from '../state/askReducer.ts'
import type {
  AnswerStyle,
  AskScope,
  ChatMessageRecord,
  ChatThreadRecord,
  RagDocRecord,
  SearchRequest,
  SearchResult,
} from '../types.ts'
import { isNotFoundAnswer, parseAndVerifyCitations } from './citations.ts'
import {
  buildComparePrompt,
  detectCompareSubjects,
  retrieveForCompare,
} from '../tasks/compare.ts'
import {
  buildContextSources,
  trimHistoryForPrompt,
  type BookMeta,
  type HistoryTurn,
} from './contextBuilder.ts'
import { buildQaMessages } from './prompts.ts'
import { rewriteQueryIfNeeded } from './queryRewrite.ts'
import { contextBudgetTokens, estimateTokensWithMargin } from './tokenBudget.ts'

export interface AskInput {
  question: string
  threadId: string | null
  documentKey: string
  scope: AskScope
  style: AnswerStyle
  spoilerGuard: boolean
  history?: HistoryTurn[]
  focusContext?: { text: string; locatorHref?: string }
  signal?: AbortSignal
  dispatch?: (action: AskAction) => void
}

export interface AnswerServiceDeps {
  loadSettings?: () => AiSettingsV1
  resolveModel?: (
    settings: AiSettingsV1,
    purpose: 'chat' | 'task',
  ) => Promise<ResolvedModelSelection | null>
  searchEngine?: (req: SearchRequest) => Promise<SearchResult>
  getDocMeta?: (documentId: string) => Promise<RagDocRecord | null>
  createThreadFn?: (documentKey: string, firstQuestion: string) => Promise<ChatThreadRecord>
  appendMessageFn?: (msg: ChatMessageRecord) => Promise<void>
}

function scopeToDocumentIds(scope: AskScope): string[] {
  if (scope.kind === 'library') return scope.documentIds.slice(0, 10)
  return [scope.documentId]
}

function buildSearchFilters(scope: AskScope): SearchRequest['filters'] {
  if (scope.kind === 'chapter') {
    return {
      unitIndex: [{ documentId: scope.documentId, unitIndex: scope.unitIndex }],
    }
  }
  if (scope.kind === 'upto') {
    return {
      unitRange: [{ documentId: scope.documentId, maxUnitIndex: scope.maxUnitIndex }],
    }
  }
  return undefined
}

function formatScopeLine(scope: AskScope): string | undefined {
  if (scope.kind === 'chapter') return `Scope: ${scope.label} only`
  if (scope.kind === 'upto') return `Scope: up to ${scope.label}`
  return undefined
}

function maxAnswerTokensFor(
  selection: ResolvedModelSelection,
  style: AnswerStyle,
): number {
  if (selection.provider.adapter === 'webllm') {
    return /1b|360m/i.test(selection.modelId) ? 450 : 500
  }
  if (selection.provider.id === 'groq') return 600
  if (style === 'concise') return 450
  if (style === 'detailed' || style === 'exam') return 1400
  return 900
}

export async function runAskQuestion(
  input: AskInput,
  deps: AnswerServiceDeps = {},
): Promise<ChatMessageRecord> {
  const dispatch = input.dispatch ?? (() => {})
  const loadSettingsFn = deps.loadSettings ?? loadAiSettings
  const resolveModelFn = deps.resolveModel ?? resolveSelection
  const searchEngineFn =
    deps.searchEngine ??
    (async (req) => {
      const engine = await engineClient.getEngine()
      return engine.search(req)
    })
  const getDocMetaFn = deps.getDocMeta ?? getRagDoc
  const createThreadFn = deps.createThreadFn ?? createThread
  const appendMessageFn = deps.appendMessageFn ?? appendMessage

  const settings = loadSettingsFn()
  let selection = await resolveModelFn(settings, 'chat')
  if (!selection) {
    const err = {
      code: 'AUTH',
      message:
        'No AI model is ready. Open AI Settings to choose an on-device model or add a provider key.',
    }
    dispatch({ type: 'STREAM_ERROR', error: err })
    throw new ProviderError({
      code: 'AUTH',
      message: err.message,
      providerId: settings.models.default?.providerId ?? 'none',
      retryable: false,
    })
  }

  const abortController = new AbortController()
  const externalSignal = input.signal
  if (externalSignal) {
    if (externalSignal.aborted) abortController.abort()
    externalSignal.addEventListener('abort', () => abortController.abort(), { once: true })
  }

  const thread: ChatThreadRecord = input.threadId
    ? {
        id: input.threadId,
        documentKey: input.documentKey,
        title: input.question.slice(0, 80),
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messageCount: 0,
      }
    : await createThreadFn(input.documentKey, input.question)

  const userMessage: ChatMessageRecord = {
    id: globalThis.crypto.randomUUID(),
    threadId: thread.id,
    role: 'user',
    content: input.question,
    createdAt: Date.now(),
    focusContext: input.focusContext,
  }
  await appendMessageFn(userMessage)

  const assistantId = globalThis.crypto.randomUUID()
  dispatch({
    type: 'ASK_START',
    thread,
    userMessage,
    assistantMessageId: assistantId,
  })

  const history = input.history ?? []
  if (history.length > 0) {
    dispatch({ type: 'ASK_PHASE', phase: 'rewriting' })
  }
  const standaloneQuery = await rewriteQueryIfNeeded({
    question: input.question,
    history,
    selection,
    signal: abortController.signal,
  })

  dispatch({ type: 'ASK_PHASE', phase: 'searching' })
  const documentIds = scopeToDocumentIds(input.scope)
  const filters = buildSearchFilters(input.scope)
  const compareSubjects = detectCompareSubjects(standaloneQuery)
  let searchResult: SearchResult

  if (compareSubjects) {
    const mergedItems = await retrieveForCompare(
      compareSubjects[0],
      compareSubjects[1],
      documentIds,
      searchEngineFn,
      filters,
    )
    searchResult = {
      items: mergedItems,
      relevance: mergedItems.length > 0 ? 'good' : 'none',
      diagnostics: { lexicalMs: 0, vectorMs: 0, totalMs: 0, candidates: mergedItems.length },
    }
  } else {
    searchResult = await searchEngineFn({
      query: standaloneQuery,
      documentIds,
      filters,
      focusText: input.focusContext?.text,
    })
  }

  const docMetas = await Promise.all(documentIds.map((id) => getDocMetaFn(id)))
  const booksById: Record<string, BookMeta> = {}
  const booksList: BookMeta[] = []
  for (let i = 0; i < documentIds.length; i++) {
    const id = documentIds[i]
    const doc = docMetas[i]
    const meta: BookMeta = {
      title: doc?.title ?? 'Book',
      author: doc?.author,
      units: doc?.units,
    }
    booksById[id] = meta
    booksList.push(meta)
  }

  if (searchResult.relevance === 'none' || searchResult.items.length === 0) {
    const notFoundMsg: ChatMessageRecord = {
      id: assistantId,
      threadId: thread.id,
      role: 'assistant',
      content: 'NOT_FOUND\nNo relevant passages were found in the selected scope.',
      createdAt: Date.now(),
      status: 'not-found',
      citations: [],
      model: {
        providerId: selection.provider.id,
        modelId: selection.modelId,
        displayName: selection.displayName,
        badge: selection.badge,
      },
      scope: input.scope,
      style: input.style,
      task: 'qa',
    }
    await appendMessageFn(notFoundMsg)
    dispatch({ type: 'STREAM_DONE', message: notFoundMsg })
    return notFoundMsg
  }

  const totalBudget = contextBudgetTokens(
    {
      adapterKind: selection.provider.adapter,
      providerId: selection.provider.id,
      modelId: selection.modelId,
      contextWindow: selection.contextWindow,
      maxContextBudgetTokens: selection.provider.limits?.maxContextBudgetTokens,
    },
    'qa',
  )

  const overheadTokens = estimateTokensWithMargin(input.question) + 220
  const sourceBudget = Math.max(400, totalBudget - overheadTokens)
  const built = buildContextSources(searchResult.items, booksById, sourceBudget)
  dispatch({ type: 'STREAM_SOURCES', sources: built.sources })

  const remainingForHistory = Math.max(0, totalBudget - built.totalTokens - overheadTokens)
  const promptHistory = trimHistoryForPrompt(history, remainingForHistory)

  const messages = buildQaMessages({
    style: input.style,
    spoilerGuard: input.spoilerGuard,
    books: booksList,
    scopeLine: formatScopeLine(input.scope),
    sourceBlocks: built.sourceBlocks,
    focusText: input.focusContext?.text,
    question: compareSubjects
      ? buildComparePrompt(compareSubjects[0], compareSubjects[1])
      : input.question,
    history: promptHistory,
  })

  const streamOnce = async (sel: ResolvedModelSelection): Promise<string> => {
    const apiKey = await sel.credentials()
    const isLocal = sel.provider.adapter === 'webllm' || sel.provider.adapter === 'chrome-prompt'
    const firstTokenTimeoutMs = isLocal ? 120_000 : 45_000

    let rawText = ''
    let gotFirstToken = false

    const timer = setTimeout(() => {
      if (!gotFirstToken) {
        abortController.abort()
      }
    }, firstTokenTimeoutMs)

    try {
      await withRetry(
        async () => {
          rawText = ''
          for await (const delta of sel.adapter.streamChat(
            {
              model: sel.modelId,
              messages,
              maxTokens: maxAnswerTokensFor(sel, input.style),
              temperature: 0.2,
              topP: 0.9,
            },
            abortController.signal,
            {
              provider: sel.provider,
              config: sel.config,
              apiKey,
            },
          )) {
            if (delta.type === 'text') {
              if (!gotFirstToken) {
                gotFirstToken = true
                clearTimeout(timer)
              }
              rawText += delta.text
              dispatch({ type: 'STREAM_DELTA', text: delta.text })
            }
          }
        },
        {
          signal: abortController.signal,
          canRetry: () => !gotFirstToken,
        },
      )
    } finally {
      clearTimeout(timer)
    }
    return rawText
  }

  dispatch({ type: 'ASK_PHASE', phase: 'generating' })
  let rawText = ''

  try {
    rawText = await streamOnce(selection)
  } catch (err) {
    const isAbort =
      abortController.signal.aborted ||
      (err instanceof ProviderError && err.code === 'ABORTED')

    if (isAbort) {
      const parsed = parseAndVerifyCitations(rawText, built.sources)
      const stoppedMsg: ChatMessageRecord = {
        id: assistantId,
        threadId: thread.id,
        role: 'assistant',
        content: parsed.cleanText || rawText,
        createdAt: Date.now(),
        status: 'stopped',
        citations: parsed.citations,
        sourcesUsed: [
          {
            documentId: documentIds[0],
            ordinals: built.sources.flatMap((s) => s.ordinals),
          },
        ],
        model: {
          providerId: selection.provider.id,
          modelId: selection.modelId,
          displayName: selection.displayName,
          badge: selection.badge,
        },
        scope: input.scope,
        style: input.style,
        task: 'qa',
      }
      await appendMessageFn(stoppedMsg)
      dispatch({ type: 'STREAM_STOPPED', message: stoppedMsg })
      return stoppedMsg
    }

    const canTryFallback =
      err instanceof ProviderError &&
      isFallbackEligible(err.code) &&
      !settings.onDeviceOnly &&
      settings.models.fallback &&
      settings.models.fallback.providerId !== selection.provider.id

    if (canTryFallback && settings.models.fallback) {
      const fallbackSettings: AiSettingsV1 = {
        ...settings,
        models: { default: settings.models.fallback },
      }
      const fallbackSel = await resolveModelFn(fallbackSettings, 'chat')
      if (fallbackSel) {
        dispatch({
          type: 'STREAM_FALLBACK',
          notice: `${selection.displayName} unavailable — switching to ${fallbackSel.displayName}`,
        })
        selection = fallbackSel
        rawText = await streamOnce(fallbackSel)
      } else {
        const msg = err instanceof Error ? err.message : 'Generation failed.'
        dispatch({
          type: 'STREAM_ERROR',
          error: { code: err instanceof ProviderError ? err.code : 'UNKNOWN', message: msg },
        })
        throw err
      }
    } else {
      const msg = err instanceof Error ? err.message : 'Generation failed.'
      dispatch({
        type: 'STREAM_ERROR',
        error: { code: err instanceof ProviderError ? err.code : 'UNKNOWN', message: msg },
      })
      throw err
    }
  }

  const nf = isNotFoundAnswer(rawText)
  const parsed = parseAndVerifyCitations(rawText, built.sources)

  const finalMsg: ChatMessageRecord = {
    id: assistantId,
    threadId: thread.id,
    role: 'assistant',
    content: nf.isNotFound ? rawText.trim() : parsed.cleanText,
    createdAt: Date.now(),
    status: nf.isNotFound ? 'not-found' : 'complete',
    citations: nf.isNotFound ? [] : parsed.citations,
    sourcesUsed: built.sources.map((s) => ({
      documentId: s.documentId,
      ordinals: s.ordinals,
    })),
    model: {
      providerId: selection.provider.id,
      modelId: selection.modelId,
      displayName: selection.displayName,
      badge: selection.badge,
    },
    scope: input.scope,
    style: input.style,
    task: 'qa',
  }

  await appendMessageFn(finalMsg)
  dispatch({ type: 'STREAM_DONE', message: finalMsg })
  return finalMsg
}
