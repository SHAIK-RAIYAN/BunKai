import { ChevronDown, EyeOff, History, Plus, SlidersHorizontal, X } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { askLauncherState } from '../../rag/state/askLauncherState'
import type { ChatMessageRecord } from '../../rag/types'
import { AskComposer } from './AskComposer'
import { AskMessageList } from './AskMessageList'
import { AskMobileSheet } from './AskMobileSheet'
import { AskStatusStrip } from './AskStatusStrip'
import { ConsentDialog } from './ConsentDialog'
import { EmptyState } from './EmptyState'
import { ScopeMenu } from './ScopeMenu'
import { ThreadList } from './ThreadList'
import { getAskSurfaceClasses } from './themeTokens'
import { useAsk } from './useAsk'

interface AskPanelProps {
  isImmersive?: boolean
}

export function AskPanel({ isImmersive = false }: AskPanelProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)
  const reduceMotion = useReducedMotion()

  const snap = useSyncExternalStore(
    askLauncherState.subscribe,
    askLauncherState.getSnapshot,
    askLauncherState.getSnapshot,
  )

  const {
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
    threads,
    messages,
  } = useAsk()

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  )
  const [contextModalMsg, setContextModalMsg] = useState<ChatMessageRecord | null>(null)
  const [scopeMenuOpen, setScopeMenuOpen] = useState(false)
  const [searchOnlyMode, setSearchOnlyMode] = useState(false)
  const [prevDefaultKey, setPrevDefaultKey] = useState<string>(() =>
    settings.models.default
      ? `${settings.models.default.providerId}::${settings.models.default.modelId}`
      : '',
  )
  const [composerSeed, setComposerSeed] = useState<{ id: number; text: string } | null>(null)

  const currentDefaultKey = settings.models.default
    ? `${settings.models.default.providerId}::${settings.models.default.modelId}`
    : ''
  if (currentDefaultKey !== prevDefaultKey) {
    setPrevDefaultKey(currentDefaultKey)
    if (currentDefaultKey) {
      setSearchOnlyMode(false)
    }
  }

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // Handle Escape priority when Ask is open
  useEffect(() => {
    if (!snap.isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (contextModalMsg) {
        e.stopPropagation()
        setContextModalMsg(null)
        return
      }
      if (pendingConsent) {
        e.stopPropagation()
        cancelConsent()
        return
      }
      if (scopeMenuOpen) {
        e.stopPropagation()
        setScopeMenuOpen(false)
        return
      }
      if (threadListOpen) {
        e.stopPropagation()
        setThreadListOpen(false)
        return
      }
      e.stopPropagation()
      askLauncherState.closeAsk()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [
    snap.isOpen,
    contextModalMsg,
    pendingConsent,
    scopeMenuOpen,
    threadListOpen,
    cancelConsent,
    setThreadListOpen,
  ])

  if (!snap.isOpen) return null

  const isReady =
    documentId !== null
      ? indexStatus.effectiveStatus === 'ready'
      : indexStatus.allReadyDocs.length > 0

  const lastUserMsg =
    [...messages].reverse().find((m) => m.role === 'user')?.content ?? null

  const scopeTitle =
    state.scope?.kind === 'chapter'
      ? currentUnitLabel || 'This chapter'
      : state.scope?.kind === 'upto'
        ? 'Up to here'
        : state.scope?.kind === 'library'
          ? state.scope.documentIds.length === 1
            ? '1 book'
            : `${state.scope.documentIds.length} books`
          : 'Entire book'

  const showSpoilerBadge =
    documentId !== null && (state.scope?.kind === 'upto' || spoilerGuard)

  const canChangeScope = Boolean(documentId) || indexStatus.allReadyDocs.length > 1

  const effectiveSearchOnly =
    searchOnlyMode || (!activeSelection && !settings.models.default)

  const panelContent = (
    <div className="relative flex flex-col flex-1 min-h-0">
      {/* Minimal Header */}
      <div className={`relative px-4 py-3 border-b shrink-0 ${s.border}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-[13.5px] font-semibold tracking-[-0.015em] truncate">
              {documentId ? bookTitle : 'Library'}
            </h2>
            {canChangeScope ? (
              <button
                type="button"
                onClick={() => setScopeMenuOpen((v) => !v)}
                className={`mt-0.5 inline-flex items-center gap-1 max-w-full text-[11.5px] transition-colors ${s.muted} hover:text-current`}
                title="Change what chapters or books Ask searches"
              >
                {showSpoilerBadge && <EyeOff size={11} className="shrink-0 opacity-80" />}
                <span className="truncate">{scopeTitle}</span>
                <ChevronDown size={11} className="shrink-0 opacity-65" />
              </button>
            ) : (
              <p className={`mt-0.5 text-[11.5px] truncate ${s.muted}`}>
                Ask anything about what you read
              </p>
            )}
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setThreadListOpen(!threadListOpen)}
              className={`p-1.5 rounded-lg transition-colors ${s.muted} hover:text-current ${s.rowHover}`}
              aria-label="Conversation history"
              title="Conversations"
            >
              <History size={15} />
            </button>
            <button
              type="button"
              onClick={newChat}
              className={`p-1.5 rounded-lg transition-colors ${s.muted} hover:text-current ${s.rowHover}`}
              aria-label="New conversation"
              title="New conversation"
            >
              <Plus size={15} />
            </button>
            {onOpenAiSettings && (
              <button
                type="button"
                onClick={onOpenAiSettings}
                className={`p-1.5 rounded-lg transition-colors ${s.muted} hover:text-current ${s.rowHover}`}
                aria-label="AI settings"
                title="AI & Model settings"
              >
                <SlidersHorizontal size={15} />
              </button>
            )}
            <button
              type="button"
              onClick={() => askLauncherState.closeAsk()}
              className={`p-1.5 rounded-lg transition-colors ${s.muted} hover:text-current ${s.rowHover}`}
              aria-label="Close Ask"
              title="Close (Esc)"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {scopeMenuOpen && (
          <ScopeMenu
            placement="header"
            documentId={documentId}
            currentUnitIndex={currentUnitIndex}
            currentUnitLabel={currentUnitLabel}
            scope={state.scope}
            readyDocs={indexStatus.allReadyDocs}
            spoilerGuard={spoilerGuard}
            onToggleSpoiler={toggleSpoilerGuard}
            onSelect={setScope}
            onClose={() => setScopeMenuOpen(false)}
          />
        )}
      </div>

      {/* Status strip (visible only when action or progress is active) */}
      {documentId && (
        <AskStatusStrip
          doc={indexStatus.doc}
          snapshot={indexStatus.snapshot}
          effectiveStatus={indexStatus.effectiveStatus}
          isPreparing={indexStatus.isPreparing}
          percent={indexStatus.percent}
          onPrepare={() => void indexStatus.prepare()}
          onPause={() => void indexStatus.pause()}
          onResume={() => void indexStatus.resume()}
          onCancel={() => void indexStatus.cancel()}
          onRebuild={() => void indexStatus.rebuild()}
          onEnableOcr={() => void indexStatus.enableOcr()}
          hideWhenUnprepared={messages.length === 0}
        />
      )}

      {/* Body: EmptyState or MessageList */}
      {messages.length === 0 && !state.streaming && !state.error ? (
        <EmptyState
          bookTitle={bookTitle}
          currentUnitLabel={currentUnitLabel}
          isLibraryMode={documentId === null}
          isReady={isReady}
          isPreparing={indexStatus.isPreparing}
          hasAiModel={!effectiveSearchOnly}
          onAskPrompt={(q) =>
            effectiveSearchOnly ? void searchPassagesOnly(q) : void askQuestion(q)
          }
          onRunBookTask={
            documentId && !effectiveSearchOnly
              ? (kind) => void runBookTask(kind)
              : undefined
          }
          onPrefillFind={(prefix = 'Find passages about ') =>
            setComposerSeed({ id: Date.now(), text: prefix })
          }
          onPassageSearch={() =>
            void searchPassagesOnly(currentUnitLabel || bookTitle)
          }
          onOpenSettings={onOpenAiSettings}
          onPrepare={
            documentId && !isReady && !indexStatus.isPreparing
              ? () => void indexStatus.prepare()
              : undefined
          }
        />
      ) : (
        <AskMessageList
          messages={messages}
          streaming={state.streaming}
          error={state.error}
          onNavigateCitation={navigateToCitation}
          onRetryMessage={(id) => void retryMessage(id)}
          onDeleteMessage={deleteMessageById}
          onShowContext={(m) => setContextModalMsg(m)}
          onRephrase={(hint) => void askQuestion(hint)}
          onOpenSettings={onOpenAiSettings}
          onSearchPassages={
            lastUserMsg ? () => void searchPassagesOnly(lastUserMsg) : undefined
          }
          showBookTitle={state.scope?.kind === 'library'}
        />
      )}

      {/* Composer */}
      <AskComposer
        isReady={isReady}
        isStreaming={state.streaming !== null}
        lastUserQuestion={lastUserMsg}
        documentId={documentId}
        style={state.style}
        settings={settings}
        activeSelection={activeSelection}
        searchOnlyMode={effectiveSearchOnly}
        focusContext={focusContext}
        seed={composerSeed}
        onClearFocusContext={() => setFocusContext(null)}
        onSend={(q) => {
          if (effectiveSearchOnly) {
            void searchPassagesOnly(q)
          } else {
            void askQuestion(q)
          }
        }}
        onStop={stopGenerating}
        onSelectModel={(pid, mid) => {
          setSearchOnlyMode(false)
          void selectModel(pid, mid)
        }}
        onSelectSearchOnly={() => setSearchOnlyMode(true)}
        onSelectStyle={setStyle}
        onOpenSettings={onOpenAiSettings}
        autoFocus={!isMobile}
      />

      {/* Thread list overlay */}
      <AnimatePresence>
        {threadListOpen && (
          <ThreadList
            threads={threads}
            activeThreadId={state.activeThreadId}
            onSelect={(id) => void selectThread(id)}
            onNewChat={newChat}
            onRename={(id, title) => void renameThreadById(id, title)}
            onDelete={(id) => void deleteThreadById(id)}
            onClose={() => setThreadListOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Consent dialog */}
      {pendingConsent && (
        <ConsentDialog
          pending={pendingConsent}
          onConfirm={() => void confirmConsent()}
          onCancel={cancelConsent}
        />
      )}

      {/* Show context sent modal */}
      {contextModalMsg && (
        <div
          role="dialog"
          aria-modal="true"
          className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        >
          <div className={`w-full max-w-sm rounded-2xl border p-4 space-y-2.5 ${s.panel}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-semibold">Passages used for this answer</h3>
              <button
                type="button"
                onClick={() => setContextModalMsg(null)}
                className={`p-1 rounded-lg ${s.muted} hover:text-current`}
              >
                <X size={14} />
              </button>
            </div>
            <div className="max-h-60 overflow-y-auto divide-y divide-current/10">
              {(contextModalMsg.citations ?? []).map((c) => (
                <div key={c.n} className="py-2 first:pt-0 last:pb-0 text-[12px]">
                  <div className={`text-[11px] font-medium mb-0.5 ${s.muted}`}>
                    [{c.n}] {c.label}
                  </div>
                  <p className="font-serif italic leading-relaxed opacity-85">{c.snippet}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )

  if (isMobile) {
    return (
      <AskMobileSheet
        isCollapsed={snap.isMobileCollapsed}
        miniBarLabel={snap.miniBarLabel}
        onExpand={() => askLauncherState.expandMobileFromMiniBar()}
        onClose={() => askLauncherState.closeAsk()}
      >
        {panelContent}
      </AskMobileSheet>
    )
  }

  return (
    <motion.aside
      role="region"
      aria-label="Ask about this book"
      initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduceMotion ? undefined : { opacity: 0, y: 10, scale: 0.98 }}
      transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
      className={`fixed right-4 ${
        isImmersive ? 'top-4' : 'top-16'
      } bottom-20 w-[400px] lg:w-[420px] xl:w-[440px] flex flex-col rounded-2xl border overflow-hidden z-50 ${s.panel}`}
    >
      {panelContent}
    </motion.aside>
  )
}
