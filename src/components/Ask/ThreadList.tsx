import { Pencil, Plus, Trash2, X } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { useTheme } from '../../context/ThemeContext'
import type { ChatThreadRecord } from '../../rag/types'
import { getAskSurfaceClasses } from './themeTokens'

function formatRelativeTime(ts: number): string {
  const diff = Math.max(0, Date.now() - ts)
  const mins = Math.floor(diff / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  return `${days}d ago`
}

interface ThreadListProps {
  threads: ChatThreadRecord[]
  activeThreadId: string | null
  onSelect: (threadId: string) => void
  onNewChat: () => void
  onRename: (threadId: string, title: string) => void
  onDelete: (threadId: string) => void
  onClose: () => void
}

export function ThreadList({
  threads,
  activeThreadId,
  onSelect,
  onNewChat,
  onRename,
  onDelete,
  onClose,
}: ThreadListProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)
  const reduceMotion = useReducedMotion()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftTitle, setDraftTitle] = useState('')

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduceMotion ? undefined : { opacity: 0, x: -12 }}
      transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
      className={`absolute inset-0 z-30 flex flex-col ${s.panel}`}
    >
      <div className={`flex items-center justify-between px-4 py-3 border-b ${s.border}`}>
        <span className="text-[13px] font-semibold tracking-[-0.01em]">Conversations</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onNewChat}
            className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-medium transition-transform active:scale-[0.96] ${s.primaryBtn}`}
          >
            <Plus size={12} />
            <span>New</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-lg transition-colors ${s.muted} hover:text-current ${s.rowHover}`}
            aria-label="Close conversation list"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5">
        {threads.length === 0 ? (
          <p className={`text-[12.5px] text-center py-10 ${s.muted}`}>
            No past conversations yet.
          </p>
        ) : (
          threads.map((t) => {
            const active = t.id === activeThreadId
            return (
              <div
                key={t.id}
                className={`group rounded-lg px-2.5 py-2 transition-colors ${
                  active
                    ? s.isLight
                      ? 'bg-zinc-100'
                      : 'bg-white/[0.08]'
                    : s.rowHover
                }`}
              >
                {editingId === t.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (draftTitle.trim()) onRename(t.id, draftTitle.trim())
                      setEditingId(null)
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      autoFocus
                      className="flex-1 bg-transparent text-[13px] border-b border-current/30 focus:outline-none py-0.5"
                    />
                    <button type="submit" className="text-[11px] font-medium px-2 py-0.5">
                      Save
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelect(t.id)}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="text-[13px] font-medium truncate">{t.title}</div>
                      <div className={`text-[11px] mt-0.5 tabular-nums ${s.faint}`}>
                        {formatRelativeTime(t.updatedAt)} · {t.messageCount}{' '}
                        {t.messageCount === 1 ? 'message' : 'messages'}
                      </div>
                    </button>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(t.id)
                          setDraftTitle(t.title)
                        }}
                        className={`p-1.5 rounded-md ${s.muted} hover:text-current hover:bg-current/10`}
                        aria-label="Rename conversation"
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(t.id)}
                        className={`p-1.5 rounded-md ${s.muted} hover:text-rose-500 hover:bg-current/10`}
                        aria-label="Delete conversation"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </motion.div>
  )
}
