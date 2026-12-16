import { Cpu, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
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
    ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
    : isOutdated
      ? 'bg-amber-500/10 text-amber-500 border-amber-500/20'
      : 'bg-white/5 border-current/15 opacity-75'

  return (
    <div
      className="relative"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border ${chipClass}`}
      >
        <Cpu size={10} />
        {isReady
          ? 'AI ready'
          : isOutdated
            ? 'Outdated'
            : <span className="font-mono">{pct}%</span>}
      </button>

      {open && (
        <div
          className={`absolute left-0 top-full mt-1 w-44 rounded-xl border p-1.5 z-30 space-y-1 ${s.panel}`}
        >
          <div className="px-2 py-1 text-[10px] opacity-65 font-mono">
            {ragDoc.chunkCount} passages
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              onRebuild(ragDoc.documentId)
            }}
            className={`w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] ${s.rowHover}`}
          >
            <RotateCcw size={11} />
            Rebuild index
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              onDeleteIndex(ragDoc.documentId)
            }}
            className={`w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] text-rose-500 ${s.rowHover}`}
          >
            <Trash2 size={11} />
            Delete index
          </button>
        </div>
      )}
    </div>
  )
}
