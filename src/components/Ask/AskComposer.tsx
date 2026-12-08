import {
  ArrowUp,
  ChevronDown,
  Cloud,
  Cpu,
  Info,
  KeyRound,
  Square,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTheme } from '../../context/ThemeContext'
import type { AnswerStyle, AskScope, RagDocRecord } from '../../rag/types'
import type { AiSettingsV1 } from '../../rag/providers/settings'
import type { ResolvedModelSelection } from '../../rag/providers/types'
import { AnswerStyleMenu } from './AnswerStyleMenu'
import { ModelPicker } from './ModelPicker'
import { ScopeMenu } from './ScopeMenu'
import { getAskSurfaceClasses } from './themeTokens'

const STYLE_LABELS: Record<AnswerStyle, string> = {
  concise: 'Concise',
  detailed: 'Detailed',
  simple: 'Simple',
  exam: 'Exam-ready',
}

interface AskComposerProps {
  isReady: boolean
  isStreaming: boolean
  lastUserQuestion: string | null
  documentId: string | null
  currentUnitIndex: number | null
  currentUnitLabel: string | null
  readyDocs: RagDocRecord[]
  scope: AskScope | null
  style: AnswerStyle
  settings: AiSettingsV1
  activeSelection: ResolvedModelSelection | null
  focusContext: { text: string; locatorHref?: string } | null
  onClearFocusContext: () => void
  onSend: (question: string) => void
  onStop: () => void
  onSelectModel: (providerId: string, modelId: string) => void
  onSelectScope: (scope: AskScope) => void
  onSelectStyle: (style: AnswerStyle) => void
  onOpenSettings?: () => void
  autoFocus?: boolean
}

export function AskComposer({
  isReady,
  isStreaming,
  lastUserQuestion,
  documentId,
  currentUnitIndex,
  currentUnitLabel,
  readyDocs,
  scope,
  style,
  settings,
  activeSelection,
  focusContext,
  onClearFocusContext,
  onSend,
  onStop,
  onSelectModel,
  onSelectScope,
  onSelectStyle,
  onOpenSettings,
  autoFocus = false,
}: AskComposerProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)
  const [text, setText] = useState('')
  const [openMenu, setOpenMenu] = useState<'model' | 'scope' | 'style' | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    if (autoFocus) {
      setTimeout(() => textareaRef.current?.focus(), 60)
    }
  }, [autoFocus])

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`
  }, [text])

  const submit = () => {
    const trimmed = text.trim()
    if (!trimmed || !isReady || isStreaming) return
    onSend(trimmed)
    setText('')
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
      return
    }
    if (e.key === 'ArrowUp' && text === '' && lastUserQuestion) {
      e.preventDefault()
      setText(lastUserQuestion)
    }
  }

  const scopeLabel =
    scope?.kind === 'chapter'
      ? 'This chapter'
      : scope?.kind === 'upto'
        ? 'Up to here'
        : scope?.kind === 'library'
          ? `${scope.documentIds.length} books`
          : 'This book'

  const modelLabel = activeSelection
    ? activeSelection.displayName
    : settings.models.default?.modelId || 'Choose model'

  const isOnDevice =
    activeSelection?.badge === 'on-device' ||
    settings.models.default?.providerId === 'webllm'

  const ModelIcon = isOnDevice
    ? Cpu
    : activeSelection?.badge === 'your-key'
      ? KeyRound
      : Cloud

  const privacyTitle = isOnDevice
    ? 'On this device — book text stays in your browser'
    : `Sends short excerpts to ${activeSelection?.provider.displayName ?? 'selected provider'}`

  return (
    <div className={`relative p-3 border-t ${s.strip}`}>
      {openMenu === 'model' && (
        <ModelPicker
          settings={settings}
          onSelect={onSelectModel}
          onClose={() => setOpenMenu(null)}
          onOpenSettings={onOpenSettings}
        />
      )}
      {openMenu === 'scope' && (
        <ScopeMenu
          documentId={documentId}
          currentUnitIndex={currentUnitIndex}
          currentUnitLabel={currentUnitLabel}
          scope={scope}
          readyDocs={readyDocs}
          onSelect={onSelectScope}
          onClose={() => setOpenMenu(null)}
        />
      )}
      {openMenu === 'style' && (
        <AnswerStyleMenu
          value={style}
          onSelect={onSelectStyle}
          onClose={() => setOpenMenu(null)}
        />
      )}

      <div className={`rounded-xl border transition-colors ${s.inputShell}`}>
        {focusContext?.text && (
          <div
            className={`mx-2 mt-2 flex items-start justify-between gap-2 rounded-lg border px-2 py-1.5 text-[11px] ${s.card}`}
          >
            <p className="font-serif italic line-clamp-2 opacity-80">
              “{focusContext.text}”
            </p>
            <button
              type="button"
              onClick={onClearFocusContext}
              className="opacity-60 hover:opacity-100 shrink-0"
              aria-label="Remove selected passage"
            >
              <X size={12} />
            </button>
          </div>
        )}

        <div className="relative flex items-end">
          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              documentId ? 'Ask about this book…' : 'Ask about your library…'
            }
            aria-label="Question"
            className="w-full resize-none bg-transparent pl-3 pr-10 py-2.5 text-[16px] sm:text-[13px] leading-snug focus:outline-none max-h-32"
          />

          <button
            type="button"
            onClick={isStreaming ? onStop : submit}
            disabled={!isStreaming && (!text.trim() || !isReady)}
            aria-label={isStreaming ? 'Stop generating' : 'Send question'}
            className={`absolute right-2 bottom-2 p-1.5 rounded-lg transition-transform active:scale-[0.95] disabled:opacity-30 ${s.primaryBtn}`}
          >
            {isStreaming ? (
              <Square size={11} className="fill-current" />
            ) : (
              <ArrowUp size={13} />
            )}
          </button>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-1.5 text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'model' ? null : 'model'))}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg max-w-[140px] transition-colors ${s.pillIdle}`}
            title="Select AI model"
          >
            <ModelIcon size={11} className="shrink-0 opacity-75" />
            <span className="truncate">{modelLabel}</span>
            <ChevronDown size={11} className="shrink-0 opacity-60" />
          </button>

          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'scope' ? null : 'scope'))}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg transition-colors ${s.pillIdle}`}
            title="Select search scope"
          >
            <span className="truncate">{scopeLabel}</span>
            <ChevronDown size={11} className="shrink-0 opacity-60" />
          </button>

          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'style' ? null : 'style'))}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg transition-colors ${s.pillIdle}`}
            title="Select answer style"
          >
            <span>{STYLE_LABELS[style]}</span>
            <ChevronDown size={11} className="shrink-0 opacity-60" />
          </button>
        </div>

        <span
          title={privacyTitle}
          aria-label={privacyTitle}
          className={`shrink-0 p-1 rounded-full ${
            isOnDevice ? 'text-emerald-500' : 'opacity-60'
          }`}
        >
          <Info size={13} />
        </span>
      </div>
    </div>
  )
}
