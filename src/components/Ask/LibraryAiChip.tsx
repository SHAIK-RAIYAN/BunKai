import { RotateCcw, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTheme } from '../../context/ThemeContext'
import type { RagDocRecord } from '../../rag/types'
import { getAskSurfaceClasses } from './themeTokens'

interface LibraryAiChipProps {
  ragDoc: RagDocRecord
  onRebuild: (documentId: string) => void
  onDeleteIndex: (documentId: string) => void
}

export function LibraryAiChip({
  ragDoc,
  onRebuild,
  onDeleteIndex,
}: LibraryAiChipProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const isReady = ragDoc.status === 'ready'
  const isOutdated = ragDoc.status === 'outdated'
  const isIndexing =
    ragDoc.status === 'extracting' ||
    ragDoc.status === 'chunked' ||
    ragDoc.status === 'embedding'

  if (!isReady && !isOutdated && !isIndexing) return null

  const pct =
    ragDoc.chunkCount > 0
      ? Math.min(100, Math.round((ragDoc.embeddedCount / ragDoc.chunkCount) * 100))
      : 0

  const chipClass = isReady
    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
    : isOutdated
      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
      : `${s.pillIdle} border-current/10`

  return (
    <div
      ref={ref}
      className="relative"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-expanded={open}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium border transition-colors ${chipClass}`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full bg-current ${
            isIndexing ? 'animate-pulse' : 'opacity-80'
          }`}
          aria-hidden="true"
        />
        {isReady ? (
          <span>Ask ready</span>
        ) : isOutdated ? (
          <span>Update index</span>
        ) : (
          <span className="font-mono tabular-nums">{pct}%</span>
        )}
      </button>

      {open && (
        <div
          className={`absolute left-0 top-full mt-1 w-44 rounded-xl border p-1.5 z-30 space-y-0.5 ${s.popover}`}
        >
          <div className={`px-2 py-1 text-[11px] tabular-nums ${s.faint}`}>
            {ragDoc.chunkCount} passages
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              onRebuild(ragDoc.documentId)
            }}
            className={`w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11.5px] transition-colors ${s.rowHover}`}
          >
            <RotateCcw size={11} />
            <span>Rebuild index</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              onDeleteIndex(ragDoc.documentId)
            }}
            className={`w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11.5px] text-rose-500 transition-colors ${s.rowHover}`}
          >
            <Trash2 size={11} />
            <span>Delete index</span>
          </button>
        </div>
      )}
    </div>
  )
}
