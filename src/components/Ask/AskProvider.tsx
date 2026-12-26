import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  appendMessage,
  createThread,
  deleteThread,
  listMessages,
  listThreads,
  renameThread,
} from '../../rag/chat/chatStore'
import { engineClient } from '../../rag/engine/engineClient'
import { runAskQuestion } from '../../rag/generation/answerService'
import {
  formatLocatorHref,
  formatSourceLocation,
} from '../../rag/generation/contextBuilder'
import { getProviderDefinition } from '../../rag/providers/catalog'
import { resolveSelection } from '../../rag/providers/registry'
import {
  getSpoilerGuard,
  loadAiSettings,
  setSpoilerGuard as persistSpoilerGuard,
  subscribeAiSettings,
  updateAiSettings,
  type AiSettingsV1,
} from '../../rag/providers/settings'
import type { ResolvedModelSelection } from '../../rag/providers/types'
import { askLauncherState } from '../../rag/state/askLauncherState'
import { askReducer, createInitialAskState } from '../../rag/state/askReducer'
import type {
  AnswerStyle,
  AskScope,
  ChatMessageRecord,
  Citation,
} from '../../rag/types'
import {
  exportStudySetMarkdown,
  generateStudySet,
} from '../../rag/tasks/studySet'
import { recapSoFar, summarizeUnit } from '../../rag/tasks/summarize'
import { useSidebar } from '../Layout/SidebarContext'
import { AskContext, type PendingConsentRequest } from './useAsk'
import { useIndexStatus } from './useIndexStatus'

interface AskProviderProps {
  documentId: string | null
  bookTitle: string
  currentUnitIndex?: number | null
  currentUnitLabel?: string | null
  onOpenAiSettings?: () => void
  children: ReactNode
}

export function AskProvider({
  documentId,
  bookTitle,
  currentUnitIndex = null,
  currentUnitLabel = null,
  onOpenAiSettings,
  children,
}: AskProviderProps) {
  const documentKey = documentId ?? 'library'
  const defaultScope: AskScope = documentId
    ? { kind: 'book', documentId }
    : { kind: 'library', documentIds: [] }

  const [settings, setSettings] = useState<AiSettingsV1>(() => loadAiSettings())
  const [state, dispatch] = useReducer(
    askReducer,
    createInitialAskState(defaultScope, settings.answerLength === 'short' ? 'concise' : 'concise'),
  )
  const [activeSelection, setActiveSelection] = useState<ResolvedModelSelection | null>(null)
  const [spoilerGuard, setSpoilerGuardState] = useState<boolean>(() =>
    documentId ? getSpoilerGuard(documentId, settings) : false,
  )
  const [focusContext, setFocusContext] = useState<{ text: string; locatorHref?: string } | null>(
    null,
  )
  const [pendingConsent, setPendingConsent] = useState<PendingConsentRequest | null>(null)
  const [threadListOpen, setThreadListOpen] = useState(false)

  const abortRef = useRef<AbortController | null>(null)
  const { navigate } = useSidebar()
  const indexStatus = useIndexStatus(documentId)

  // Sync pending selection from AskSelectionPill into focusContext
  useEffect(() => {
    const syncSelection = () => {
      const snap = askLauncherState.getSnapshot()
      if (snap.isOpen && snap.pendingSelection) {
        setFocusContext(snap.pendingSelection)
        askLauncherState.setPendingSelection(null)
      }
    }
    syncSelection()
    return askLauncherState.subscribe(syncSelection)
  }, [])

  // Refresh resolved selection whenever settings change
  useEffect(() => {
    let active = true
    void resolveSelection(settings, 'chat').then((sel) => {
      if (active) setActiveSelection(sel)
    })
    return () => {
      active = false
    }
  }, [settings])

  // Sync settings updates from AiSettingsSheet without requiring page reload
  useEffect(() => {
    return subscribeAiSettings(() => {
      setSettings(loadAiSettings())
    })
  }, [])

  // Load threads when documentKey changes
  useEffect(() => {
    let active = true
    setSpoilerGuardState(documentId ? getSpoilerGuard(documentId, loadAiSettings()) : false)
    dispatch({
      type: 'SET_SCOPE',
      scope: documentId ? { kind: 'book', documentId } : { kind: 'library', documentIds: [] },
    })
    dispatch({ type: 'SELECT_THREAD', threadId: null })
    void listThreads(documentKey).then((threads) => {
      if (active) {
        dispatch({ type: 'SET_THREADS', threads })
      }
    })
    return () => {
      active = false
    }
  }, [documentId, documentKey])

  // Sync streaming indicator with launcher badge
  useEffect(() => {
    askLauncherState.setStreaming(state.streaming !== null)
  }, [state.streaming])

  const stopGenerating = useCallback(() => {
    abortRef.current?.abort()
  }, [])

  const askQuestion = useCallback(
    async (question: string) => {
      const trimmed = question.trim()
      if (!trimmed || state.streaming) return

      // If user chose a cloud model in Settings before consenting to external excerpts, prompt now.
      if (!activeSelection && settings.models.default && !settings.onDeviceOnly) {
        const ref = settings.models.default
        const def = getProviderDefinition(ref.providerId, settings.providers[ref.providerId])
        const cfg = settings.providers[ref.providerId]
        const isCloud = def && def.adapter !== 'webllm' && def.adapter !== 'chrome-prompt'
        if (isCloud && !cfg?.consentGiven) {
          setPendingConsent({
            providerId: ref.providerId,
            modelId: ref.modelId,
            displayName: def.displayName,
            privacyNote: def.privacyNote,
            termsUrl: def.termsUrl,
          })
          return
        }
      }

      const scope: AskScope =
        state.scope ??
        (documentId
          ? { kind: 'book', documentId }
          : {
              kind: 'library',
              documentIds: indexStatus.allReadyDocs.map((d) => d.documentId),
            })

      const controller = new AbortController()
      abortRef.current = controller

      const history = state.messages.map((m) => ({
        role: m.role,
        content: m.content,
      }))

      try {
        await runAskQuestion({
          question: trimmed,
          threadId: state.activeThreadId,
          documentKey,
          scope,
          style: state.style,
          spoilerGuard,
          history,
          focusContext: focusContext ?? undefined,
          signal: controller.signal,
          dispatch,
        })
        setFocusContext(null)
      } catch {
        // Error is already dispatched to state.error via STREAM_ERROR
      } finally {
        abortRef.current = null
      }
    },
    [
      activeSelection,
      documentId,
      documentKey,
      focusContext,
      indexStatus.allReadyDocs,
      settings.models.default,
      settings.onDeviceOnly,
      settings.providers,
      spoilerGuard,
      state.activeThreadId,
      state.messages,
      state.scope,
      state.streaming,
      state.style,
    ],
  )

  const runBookTask = useCallback(
    async (kind: 'summary' | 'recap' | 'study') => {
      if (!documentId || state.streaming) return
      if (!activeSelection) {
        await askQuestion(
          kind === 'summary'
            ? 'Summarize this chapter.'
            : kind === 'recap'
              ? 'Recap the story so far.'
              : 'Make a study set for this chapter.',
        )
        return
      }

      const unitIdx = currentUnitIndex ?? 0
      const label =
        kind === 'summary'
          ? `Summarize ${currentUnitLabel || `Section ${unitIdx + 1}`}`
          : kind === 'recap'
            ? 'Recap the story so far'
            : `Study set for ${currentUnitLabel || `Section ${unitIdx + 1}`}`

      const thread = state.activeThreadId
        ? state.threads.find((t) => t.id === state.activeThreadId) ??
          (await createThread(documentKey, label))
        : await createThread(documentKey, label)

      const userMsg: ChatMessageRecord = {
        id: crypto.randomUUID(),
        threadId: thread.id,
        role: 'user',
        content: label,
        createdAt: Date.now(),
      }
      await appendMessage(userMsg)
      const assistantId = crypto.randomUUID()
      dispatch({
        type: 'ASK_START',
        thread,
        userMessage: userMsg,
        assistantMessageId: assistantId,
      })

      const controller = new AbortController()
      abortRef.current = controller

      try {
        let content = ''
        let citations: Citation[] = []
        if (kind === 'summary') {
          const res = await summarizeUnit({
            documentId,
            unitIndex: unitIdx,
            style: state.style,
            selection: activeSelection,
            signal: controller.signal,
          })
          content = res.content
          citations = res.citations
        } else if (kind === 'recap') {
          const res = await recapSoFar({
            documentId,
            maxUnitIndex: unitIdx,
            style: state.style,
            selection: activeSelection,
            signal: controller.signal,
          })
          content = res.note ? `${res.content}\n\n_${res.note}_` : res.content
          citations = res.citations
        } else {
          const res = await generateStudySet({
            documentId,
            unitIndex: unitIdx,
            selection: activeSelection,
            signal: controller.signal,
          })
          content = exportStudySetMarkdown(res.unitLabel, res.data)
          citations = res.citations
        }

        const assistantMsg: ChatMessageRecord = {
          id: assistantId,
          threadId: thread.id,
          role: 'assistant',
          content,
          createdAt: Date.now(),
          status: 'complete',
          citations,
          model: {
            providerId: activeSelection.provider.id,
            modelId: activeSelection.modelId,
            displayName: activeSelection.displayName,
            badge: activeSelection.badge,
          },
          task: kind,
        }
        await appendMessage(assistantMsg)
        dispatch({ type: 'STREAM_DONE', message: assistantMsg })
      } catch (err) {
        dispatch({
          type: 'STREAM_ERROR',
          error: {
            code: 'UNKNOWN',
            message: err instanceof Error ? err.message : 'Book task failed.',
          },
        })
      } finally {
        abortRef.current = null
      }
    },
    [
      activeSelection,
      askQuestion,
      currentUnitIndex,
      currentUnitLabel,
      documentId,
      documentKey,
      state.activeThreadId,
      state.streaming,
      state.style,
      state.threads,
    ],
  )

  const searchPassagesOnly = useCallback(
    async (query: string) => {
      const trimmed = query.trim()
      if (!trimmed || state.streaming) return

      const scope: AskScope =
        state.scope ??
        (documentId
          ? { kind: 'book', documentId }
          : {
              kind: 'library',
              documentIds: indexStatus.allReadyDocs.map((d) => d.documentId),
            })

      const docIds =
        scope.kind === 'library' ? scope.documentIds.slice(0, 10) : [scope.documentId]
      const thread = state.activeThreadId
        ? state.threads.find((t) => t.id === state.activeThreadId) ??
          (await createThread(documentKey, trimmed))
        : await createThread(documentKey, trimmed)

      const userMsg: ChatMessageRecord = {
        id: crypto.randomUUID(),
        threadId: thread.id,
        role: 'user',
        content: trimmed,
        createdAt: Date.now(),
      }
      await appendMessage(userMsg)
      const assistantId = crypto.randomUUID()
      dispatch({
        type: 'ASK_START',
        thread,
        userMessage: userMsg,
        assistantMessageId: assistantId,
      })

      try {
        const engine = await engineClient.getEngine()
        const res = await engine.search({
          query: trimmed,
          documentIds: docIds,
          k: 8,
        })

        const citations: Citation[] = res.items.slice(0, 8).map((item, idx) => {
          const hit =
            item.passages.find((p) => p.ordinal === item.hitOrdinals[0]) ??
            item.passages[0]
          const docMeta =
            item.documentId === indexStatus.doc?.documentId
              ? indexStatus.doc
              : indexStatus.allReadyDocs.find((d) => d.documentId === item.documentId)
          return {
            n: idx + 1,
            documentId: item.documentId,
            bookTitle: docMeta?.title ?? bookTitle,
            label: formatSourceLocation(hit, docMeta?.units),
            href: formatLocatorHref(hit.locator),
            snippet: hit.text.slice(0, 220),
            chunkOrdinal: hit.ordinal,
            source: hit.source,
            support: 'strong',
          }
        })

        const assistantMsg: ChatMessageRecord = {
          id: assistantId,
          threadId: thread.id,
          role: 'assistant',
          content:
            citations.length > 0
              ? `Found ${citations.length} matching passage${citations.length === 1 ? '' : 's'} in the book:`
              : 'NOT_FOUND\nNo matching passages were found for that search.',
          createdAt: Date.now(),
          status: citations.length > 0 ? 'complete' : 'not-found',
          citations,
          scope,
          task: 'search',
        }
        await appendMessage(assistantMsg)
        dispatch({ type: 'STREAM_DONE', message: assistantMsg })
      } catch (err) {
        dispatch({
          type: 'STREAM_ERROR',
          error: {
            code: 'UNKNOWN',
            message: err instanceof Error ? err.message : 'Passage search failed.',
          },
        })
      }
    },
    [
      bookTitle,
      documentId,
      documentKey,
      indexStatus.allReadyDocs,
      indexStatus.doc,
      state.activeThreadId,
      state.scope,
      state.streaming,
      state.threads,
    ],
  )

  const retryMessage = useCallback(
    async (messageId: string, override?: { providerId: string; modelId: string }) => {
      const idx = state.messages.findIndex((m) => m.id === messageId)
      if (idx <= 0) return
      const prevUser = [...state.messages.slice(0, idx)]
        .reverse()
        .find((m) => m.role === 'user')
      if (!prevUser) return

      if (override) {
        const next = updateAiSettings({
          models: { ...settings.models, default: override },
        })
        setSettings(next)
      }
      await askQuestion(prevUser.content)
    },
    [askQuestion, settings.models, state.messages],
  )

  const deleteMessageById = useCallback(
    (messageId: string) => {
      dispatch({
        type: 'SET_MESSAGES',
        messages: state.messages.filter((m) => m.id !== messageId),
      })
    },
    [state.messages],
  )

  const newChat = useCallback(() => {
    dispatch({ type: 'SELECT_THREAD', threadId: null })
    setThreadListOpen(false)
  }, [])

  const selectThread = useCallback(async (threadId: string) => {
    const msgs = await listMessages(threadId)
    dispatch({ type: 'SELECT_THREAD', threadId })
    dispatch({ type: 'SET_MESSAGES', messages: msgs })
    setThreadListOpen(false)
  }, [])

  const renameThreadById = useCallback(
    async (threadId: string, title: string) => {
      await renameThread(threadId, title)
      const threads = await listThreads(documentKey)
      dispatch({ type: 'SET_THREADS', threads })
    },
    [documentKey],
  )

  const deleteThreadById = useCallback(
    async (threadId: string) => {
      await deleteThread(threadId)
      const threads = await listThreads(documentKey)
      dispatch({ type: 'SET_THREADS', threads })
      if (state.activeThreadId === threadId) {
        dispatch({ type: 'SELECT_THREAD', threadId: null })
      }
    },
    [documentKey, state.activeThreadId],
  )

  const setScope = useCallback(
    (scope: AskScope) => {
      dispatch({ type: 'SET_SCOPE', scope })
      if (documentId) {
        const isUpto = scope.kind === 'upto'
        setSpoilerGuardState(isUpto)
        persistSpoilerGuard(documentId, isUpto)
      }
    },
    [documentId],
  )

  const setStyle = useCallback((style: AnswerStyle) => {
    dispatch({ type: 'SET_STYLE', style })
  }, [])

  const toggleSpoilerGuard = useCallback(() => {
    if (!documentId) return
    const next = !spoilerGuard
    setSpoilerGuardState(next)
    persistSpoilerGuard(documentId, next)
    if (next && currentUnitIndex !== null) {
      dispatch({
        type: 'SET_SCOPE',
        scope: {
          kind: 'upto',
          documentId,
          maxUnitIndex: currentUnitIndex,
          label: currentUnitLabel || `Section ${currentUnitIndex + 1}`,
        },
      })
    } else if (!next && state.scope?.kind === 'upto') {
      dispatch({ type: 'SET_SCOPE', scope: { kind: 'book', documentId } })
    }
  }, [currentUnitIndex, currentUnitLabel, documentId, spoilerGuard, state.scope?.kind])

  const selectModel = useCallback(
    async (providerId: string, modelId: string) => {
      const def = getProviderDefinition(providerId, settings.providers[providerId])
      const existingCfg = settings.providers[providerId]
      const isCloud =
        def && def.adapter !== 'webllm' && def.adapter !== 'chrome-prompt'

      if (isCloud && !existingCfg?.consentGiven) {
        setPendingConsent({
          providerId,
          modelId,
          displayName: def.displayName,
          privacyNote: def.privacyNote,
          termsUrl: def.termsUrl,
        })
        return
      }

      const next = updateAiSettings({
        onDeviceOnly: providerId === 'webllm' ? settings.onDeviceOnly : false,
        models: { ...settings.models, default: { providerId, modelId } },
        providers: {
          ...settings.providers,
          [providerId]: {
            ...(existingCfg ?? { providerId, enabled: true }),
            enabled: true,
            modelId,
          },
        },
      })
      setSettings(next)
    },
    [settings],
  )

  const confirmConsent = useCallback(async () => {
    if (!pendingConsent) return
    const { providerId, modelId } = pendingConsent
    const existingCfg = settings.providers[providerId]
    const next = updateAiSettings({
      onDeviceOnly: false,
      models: { ...settings.models, default: { providerId, modelId } },
      providers: {
        ...settings.providers,
        [providerId]: {
          ...(existingCfg ?? { providerId, enabled: true }),
          enabled: true,
          modelId,
          consentGiven: true,
        },
      },
    })
    setSettings(next)
    setPendingConsent(null)
  }, [pendingConsent, settings])

  const cancelConsent = useCallback(() => {
    setPendingConsent(null)
  }, [])

  const navigateToCitation = useCallback(
    (citation: Citation) => {
      if (!citation.href) return
      if (citation.documentId && citation.documentId !== documentId) {
        askLauncherState.requestCrossBookNavigation(citation.documentId, citation.href)
        return
      }
      navigate(citation.href)
      if (typeof window !== 'undefined' && window.innerWidth < 640) {
        askLauncherState.collapseMobileToMiniBar(`[${citation.n}] ${citation.label}`)
      }
    },
    [documentId, navigate],
  )

  return (
    <AskContext.Provider
      value={{
        documentId,
        bookTitle,
        currentUnitIndex,
        currentUnitLabel,
        state,
        settings,
        activeSelection,
        spoilerGuard,
        focusContext,
        pendingConsent,
        threadListOpen,
        setThreadListOpen,
        indexStatus,
        askQuestion,
        runBookTask,
        searchPassagesOnly,
        stopGenerating,
        retryMessage,
        deleteMessageById,
        newChat,
        selectThread,
        renameThreadById,
        deleteThreadById,
        setScope,
        setStyle,
        toggleSpoilerGuard,
        setFocusContext,
        selectModel,
        confirmConsent,
        cancelConsent,
        navigateToCitation,
        onOpenAiSettings,
        threads: state.threads,
        messages: state.messages,
      }}
    >
      {children}
    </AskContext.Provider>
  )
}
