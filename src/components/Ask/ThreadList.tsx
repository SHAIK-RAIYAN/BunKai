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
      initial={reduceMotion ? false : { opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduceMotion ? undefined : { opacity: 0, x: -16 }}
      transition={{ duration: 0.18 }}
      className={`absolute inset-0 z-30 flex flex-col ${s.panel}`}
    >
      <div className={`flex items-center justify-between px-4 py-3 border-b ${s.strip}`}>
        <span className="text-xs font-semibold tracking-tight">Conversations</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onNewChat}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium ${s.primaryBtn}`}
          >
            <Plus size={12} />
            New chat
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded opacity-60 hover:opacity-100"
            aria-label="Close conversation list"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
        {threads.length === 0 ? (
          <p className="text-xs opacity-55 text-center py-8">No past conversations yet.</p>
        ) : (
          threads.map((t) => {
            const active = t.id === activeThreadId
            return (
              <div
                key={t.id}
                className={`group rounded-xl border p-2.5 transition-colors ${
                  active ? `${s.card} border-current/30` : `${s.card} ${s.cardHover}`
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
                      className="flex-1 bg-transparent text-xs border-b border-current/30 focus:outline-none py-0.5"
                    />
                    <button type="submit" className="text-[11px] font-medium px-2 py-0.5">
                      Save
                    </button>
                  </form>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelect(t.id)}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="text-xs font-medium truncate">{t.title}</div>
                      <div className="text-[10px] opacity-55 mt-0.5 font-mono">
                        {formatRelativeTime(t.updatedAt)} · {t.messageCount} msg
                      </div>
                    </button>
                    <div className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(t.id)
                          setDraftTitle(t.title)
                        }}
                        className="p-1 rounded hover:bg-current/10"
                        aria-label="Rename conversation"
                      >
                        <Pencil size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(t.id)}
                        className="p-1 rounded hover:bg-current/10 text-rose-500"
                        aria-label="Delete conversation"
                      >
                        <Trash2 size={11} />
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
