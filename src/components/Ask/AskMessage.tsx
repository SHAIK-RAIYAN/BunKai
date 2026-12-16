import { Check, Copy, Eye, MoreHorizontal, RotateCcw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { isNotFoundAnswer } from '../../rag/generation/citations'
import type { ChatMessageRecord, Citation } from '../../rag/types'
import { AnswerMarkdown } from './AnswerMarkdown'
import { NotFoundCard } from './NotFoundCard'
import { SourceList } from './SourceList'
import { getAskSurfaceClasses } from './themeTokens'

interface AskMessageProps {
  message: ChatMessageRecord
  onNavigateCitation: (citation: Citation) => void
  onRetry?: () => void
  onDelete?: () => void
  onShowContext?: (msg: ChatMessageRecord) => void
  onRephrase?: (hint: string) => void
  showBookTitle?: boolean
}

export function AskMessage({
  message,
  onNavigateCitation,
  onRetry,
  onDelete,
  onShowContext,
  onRephrase,
  showBookTitle = false,
}: AskMessageProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)
  const [copied, setCopied] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setMenuOpen(false)
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div
          className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 space-y-1.5 ${
            s.isLight
              ? 'bg-zinc-100 text-zinc-900'
              : 'bg-white/[0.08] text-zinc-100'
          }`}
        >
          {message.focusContext?.text && (
            <blockquote
              className={`border-l-2 border-current/25 pl-2.5 font-serif italic text-[12px] line-clamp-2 ${s.muted}`}
            >
              {message.focusContext.text}
            </blockquote>
          )}
          <p className="text-[14px] sm:text-[13.5px] leading-[1.5]">
            {message.content}
          </p>
        </div>
      </div>
    )
  }

  const nf = isNotFoundAnswer(message.content)
  const citations = message.citations ?? []
  const weakCount = citations.filter((c) => c.support === 'weak').length
  const weakMajority = citations.length > 0 && weakCount / citations.length > 0.5
  const noCitationsWarning =
    message.status === 'complete' &&
    message.task !== 'search' &&
    !nf.isNotFound &&
    citations.length === 0

  const handleCopy = () => {
    void navigator.clipboard?.writeText(message.content)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className="group space-y-2">
      {message.status === 'not-found' || nf.isNotFound ? (
        <NotFoundCard
          detail={nf.detail}
          closestPassages={citations}
          onNavigateCitation={onNavigateCitation}
          onRephrase={onRephrase}
        />
      ) : (
        <AnswerMarkdown
          text={message.content}
          citations={citations}
          onNavigateCitation={onNavigateCitation}
        />
      )}

      {message.status === 'stopped' && (
        <p className={`text-[11px] ${s.faint}`}>Stopped early</p>
      )}

      {weakMajority && (
        <p className={`text-[11.5px] italic ${s.muted}`}>
          Note: check the cited passages closely — support here may be partial.
        </p>
      )}
      {noCitationsWarning && (
        <p className={`text-[11.5px] italic ${s.muted}`}>
          No direct passages were cited for this answer.
        </p>
      )}

      {citations.length > 0 && message.status !== 'not-found' && (
        <SourceList
          citations={citations}
          onNavigate={onNavigateCitation}
          defaultExpanded={message.task === 'search'}
          showBookTitle={showBookTitle}
        />
      )}

      <div
        ref={menuRef}
        className={`relative flex items-center justify-between gap-2 pt-0.5 transition-opacity ${
          menuOpen
            ? 'opacity-100'
            : 'opacity-70 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100'
        }`}
      >
        <span className={`text-[11px] truncate ${s.faint}`}>
          {message.task === 'search'
            ? 'Passage search'
            : message.model?.displayName ?? ''}
        </span>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className={`p-1.5 rounded-md transition-colors ${s.muted} hover:text-current ${s.rowHover}`}
            aria-label="Copy answer"
            title="Copy"
          >
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>

          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className={`p-1.5 rounded-md transition-colors ${s.muted} hover:text-current ${s.rowHover}`}
              aria-label="Try again"
              title="Try again"
            >
              <RotateCcw size={12} />
            </button>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen((p) => !p)}
            className={`p-1.5 rounded-md transition-colors ${s.muted} hover:text-current ${s.rowHover}`}
            aria-label="More actions"
            title="More"
          >
            <MoreHorizontal size={12} />
          </button>
        </div>

        {menuOpen && (
          <div
            className={`absolute right-0 bottom-full mb-1 w-44 rounded-xl border p-1 z-30 ${s.popover}`}
          >
            {onShowContext && message.sourcesUsed && message.sourcesUsed.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onShowContext(message)
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11.5px] text-left transition-colors ${s.rowHover}`}
              >
                <Eye size={12} />
                <span>View passages used</span>
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onDelete()
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11.5px] text-left text-rose-500 transition-colors ${s.rowHover}`}
              >
                <Trash2 size={12} />
                <span>Delete</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
