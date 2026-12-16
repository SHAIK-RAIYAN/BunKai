import { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import type { ChatMessageRecord, Citation } from '../../rag/types'
import type { StreamingState } from '../../rag/state/askReducer'
import { AnswerMarkdown } from './AnswerMarkdown'
import { AskMessage } from './AskMessage'
import { ErrorCard } from './ErrorCard'

interface AskMessageListProps {
  messages: ChatMessageRecord[]
  streaming: StreamingState | null
  error: { code: string; message: string } | null
  onNavigateCitation: (citation: Citation) => void
  onRetryMessage: (messageId: string) => void
  onDeleteMessage: (messageId: string) => void
  onShowContext: (msg: ChatMessageRecord) => void
  onRephrase: (hint: string) => void
  onOpenSettings?: () => void
  onSearchPassages?: () => void
  showBookTitle?: boolean
}

export function AskMessageList({
  messages,
  streaming,
  error,
  onNavigateCitation,
  onRetryMessage,
  onDeleteMessage,
  onShowContext,
  onRephrase,
  onOpenSettings,
  onSearchPassages,
  showBookTitle = false,
}: AskMessageListProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    if (distFromBottom < 120) {
      el.scrollTop = el.scrollHeight
    }
  }, [messages.length, streaming?.rawText, error])

  const streamingCitations: Citation[] = (streaming?.sources ?? []).map((src) => ({
    n: src.id,
    documentId: src.documentId,
    bookTitle: src.bookTitle,
    label: src.location,
    href: src.href,
    snippet: src.text.slice(0, 200),
    chunkOrdinal: src.chunkOrdinal,
    source: src.source,
  }))

  return (
    <div
      ref={containerRef}
      role="log"
      aria-live="polite"
      aria-relevant="additions"
      className="flex-1 overflow-y-auto px-4 py-4 space-y-5 select-text"
    >
      {messages.map((msg) => (
        <motion.div
          key={msg.id}
          initial={reduceMotion ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
        >
          <AskMessage
            message={msg}
            onNavigateCitation={onNavigateCitation}
            onRetry={
              msg.role === 'assistant' ? () => onRetryMessage(msg.id) : undefined
            }
            onDelete={() => onDeleteMessage(msg.id)}
            onShowContext={onShowContext}
            onRephrase={onRephrase}
            showBookTitle={showBookTitle}
          />
        </motion.div>
      ))}

      {streaming && (
        <div className="space-y-2">
          <div className="text-[10px] font-mono uppercase tracking-wider opacity-45">
            {streaming.phase === 'rewriting'
              ? 'Understanding follow-up…'
              : streaming.phase === 'searching'
                ? 'Searching passages…'
                : 'ANSWER'}
          </div>

          {streaming.fallbackNotice && (
            <p className="text-[11px] text-amber-500">{streaming.fallbackNotice}</p>
          )}

          {streaming.phase === 'generating' && (
            <AnswerMarkdown
              text={streaming.rawText}
              streaming={true}
              citations={streamingCitations}
              onNavigateCitation={onNavigateCitation}
            />
          )}
        </div>
      )}

      {error && (
        <ErrorCard
          code={error.code}
          message={error.message}
          onRetry={
            messages.length > 0
              ? () => onRetryMessage(messages[messages.length - 1].id)
              : undefined
          }
          onOpenSettings={onOpenSettings}
          onSearchPassages={onSearchPassages}
        />
      )}
    </div>
  )
}
