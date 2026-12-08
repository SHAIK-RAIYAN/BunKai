import { Check, Copy, MoreHorizontal, RotateCcw, Trash2, Eye } from 'lucide-react'
import { useState } from 'react'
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

const BADGE_LABEL: Record<string, string> = {
  'on-device': 'On-device',
  'free-tier': 'Free tier',
  'your-key': 'Your key',
  custom: 'Custom',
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

  if (message.role === 'user') {
    return (
      <div className="space-y-1.5">
        <div className="text-[10px] font-mono uppercase tracking-wider opacity-40">
          You
        </div>
        {message.focusContext?.text && (
          <blockquote className="border-l-2 border-current/20 pl-3 font-serif italic text-[12.5px] opacity-70 line-clamp-3">
            {message.focusContext.text}
          </blockquote>
        )}
        <p className="text-[15px] sm:text-[13px] font-medium leading-relaxed">
          {message.content}
        </p>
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
    setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider opacity-45">
        <span className="truncate">
          {message.task === 'search'
            ? 'PASSAGE SEARCH'
            : message.model
              ? `ANSWER · ${message.model.displayName} · ${BADGE_LABEL[message.model.badge] ?? message.model.badge}`
              : 'ANSWER'}
        </span>
        {message.status === 'stopped' && (
          <span className="shrink-0 text-amber-500">Stopped</span>
        )}
      </div>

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

      {weakMajority && (
        <p className="text-[11px] opacity-60 italic">
          Some statements may not be directly supported by the sources — check the citations.
        </p>
      )}
      {noCitationsWarning && (
        <p className="text-[11px] opacity-60 italic">
          No sources were cited for this answer.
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

      <div className="relative flex items-center justify-end gap-1 pt-0.5">
        <button
          type="button"
          onClick={handleCopy}
          className="p-1.5 rounded opacity-50 hover:opacity-100 transition-opacity"
          aria-label="Copy answer"
          title="Copy answer"
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
        </button>

        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="p-1.5 rounded opacity-50 hover:opacity-100 transition-opacity"
            aria-label="Retry answer"
            title="Retry"
          >
            <RotateCcw size={12} />
          </button>
        )}

        <button
          type="button"
          onClick={() => setMenuOpen((p) => !p)}
          className="p-1.5 rounded opacity-50 hover:opacity-100 transition-opacity"
          aria-label="More message actions"
          title="More actions"
        >
          <MoreHorizontal size={12} />
        </button>

        {menuOpen && (
          <div
            className={`absolute right-0 bottom-full mb-1 w-44 rounded-xl border p-1 z-30 ${s.panel}`}
          >
            {onShowContext && message.sourcesUsed && message.sourcesUsed.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onShowContext(message)
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] text-left ${s.rowHover}`}
              >
                <Eye size={12} />
                Show context sent
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onDelete()
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] text-left text-rose-500 ${s.rowHover}`}
              >
                <Trash2 size={12} />
                Delete message
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
