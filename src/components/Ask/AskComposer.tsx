import { ArrowUp, ChevronDown, Search, Square, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTheme } from '../../context/ThemeContext'
import type { AiSettingsV1 } from '../../rag/providers/settings'
import type { ResolvedModelSelection } from '../../rag/providers/types'
import type { AnswerStyle } from '../../rag/types'
import { AnswerStyleMenu } from './AnswerStyleMenu'
import { ModelPicker } from './ModelPicker'
import { getAskSurfaceClasses } from './themeTokens'

const STYLE_LABELS: Record<AnswerStyle, string> = {
  concise: 'Concise',
  detailed: 'Detailed',
  simple: 'Simple',
  exam: 'Study notes',
}

interface AskComposerProps {
  isReady: boolean
  isStreaming: boolean
  lastUserQuestion: string | null
  documentId: string | null
  style: AnswerStyle
  settings: AiSettingsV1
  activeSelection: ResolvedModelSelection | null
  searchOnlyMode: boolean
  focusContext: { text: string; locatorHref?: string } | null
  seed?: { id: number; text: string } | null
  onClearFocusContext: () => void
  onSend: (question: string) => void
  onStop: () => void
  onSelectModel: (providerId: string, modelId: string) => void
  onSelectSearchOnly: () => void
  onSelectStyle: (style: AnswerStyle) => void
  onOpenSettings?: () => void
  autoFocus?: boolean
}

export function AskComposer({
  isReady,
  isStreaming,
  lastUserQuestion,
  documentId,
  style,
  settings,
  activeSelection,
  searchOnlyMode,
  focusContext,
  seed,
  onClearFocusContext,
  onSend,
  onStop,
  onSelectModel,
  onSelectSearchOnly,
  onSelectStyle,
  onOpenSettings,
  autoFocus = false,
}: AskComposerProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)
  const [text, setText] = useState('')
  const [prevSeedId, setPrevSeedId] = useState<number | null>(null)
  const [openMenu, setOpenMenu] = useState<'model' | 'style' | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  if (seed && seed.id !== prevSeedId) {
    setPrevSeedId(seed.id)
    setText(seed.text)
  }

  useEffect(() => {
    if (autoFocus) {
      const id = window.setTimeout(() => textareaRef.current?.focus(), 60)
      return () => window.clearTimeout(id)
    }
  }, [autoFocus])

  useEffect(() => {
    if (!seed) return
    const id = window.setTimeout(() => {
      const el = textareaRef.current
      if (!el) return
      el.focus()
      el.setSelectionRange(el.value.length, el.value.length)
    }, 20)
    return () => window.clearTimeout(id)
  }, [seed])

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

  const modelLabel = searchOnlyMode
    ? 'Passage search'
    : activeSelection
      ? activeSelection.displayName
      : settings.models.default?.modelId
        ? settings.models.default.modelId.split('/').pop() || 'Choose model'
        : 'Passage search'

  return (
    <div className={`relative px-3.5 pt-2.5 pb-3 border-t ${s.border}`}>
      {openMenu === 'model' && (
        <ModelPicker
          settings={settings}
          searchOnlyMode={searchOnlyMode}
          onSelect={onSelectModel}
          onSelectSearchOnly={onSelectSearchOnly}
          onClose={() => setOpenMenu(null)}
          onOpenSettings={onOpenSettings}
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
            className={`mx-2.5 mt-2 pb-2 border-b flex items-start justify-between gap-2 text-[12px] ${s.border}`}
          >
            <p className={`font-serif italic line-clamp-2 leading-snug ${s.muted}`}>
              “{focusContext.text}”
            </p>
            <button
              type="button"
              onClick={onClearFocusContext}
              className={`p-0.5 rounded shrink-0 ${s.faint} hover:text-current`}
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
              searchOnlyMode
                ? 'Search passages in this book…'
                : documentId
                  ? 'Ask a question…'
                  : 'Ask across your books…'
            }
            aria-label="Question"
            className="w-full resize-none bg-transparent pl-3.5 pr-11 py-2.5 text-[16px] sm:text-[13.5px] leading-snug focus:outline-none max-h-32"
          />

          <button
            type="button"
            onClick={isStreaming ? onStop : submit}
            disabled={!isStreaming && (!text.trim() || !isReady)}
            aria-label={isStreaming ? 'Stop generating' : 'Send question'}
            className={`absolute right-2 bottom-2 h-7 w-7 flex items-center justify-center rounded-lg transition-transform active:scale-[0.95] disabled:opacity-25 ${s.primaryBtn}`}
          >
            {isStreaming ? (
              <Square size={10} className="fill-current" />
            ) : (
              <ArrowUp size={14} strokeWidth={2.2} />
            )}
          </button>
        </div>
      </div>

      <div className="mt-1.5 px-0.5 flex items-center justify-between gap-2 text-[11px]">
        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === 'model' ? null : 'model'))}
          className={`inline-flex items-center gap-1 py-0.5 px-1.5 -ml-1.5 rounded-md max-w-[65%] transition-colors ${s.muted} hover:text-current ${s.rowHover}`}
          title="Switch AI model or passage search"
        >
          {searchOnlyMode && <Search size={11} className="shrink-0 opacity-75" />}
          <span className="truncate">{modelLabel}</span>
          <ChevronDown size={11} className="shrink-0 opacity-60" />
        </button>

        {!searchOnlyMode && (
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'style' ? null : 'style'))}
            className={`inline-flex items-center gap-1 py-0.5 px-1.5 -mr-1.5 rounded-md transition-colors ${s.muted} hover:text-current ${s.rowHover}`}
            title="Answer length and tone"
          >
            <span>{STYLE_LABELS[style]}</span>
            <ChevronDown size={11} className="shrink-0 opacity-60" />
          </button>
        )}
      </div>
    </div>
  )
}
