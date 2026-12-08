import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import type { Citation } from '../../rag/types'
import { SourceCard } from './SourceCard'

interface SourceListProps {
  citations: Citation[]
  onNavigate: (citation: Citation) => void
  defaultExpanded?: boolean
  showBookTitle?: boolean
}

export function SourceList({
  citations,
  onNavigate,
  defaultExpanded = false,
  showBookTitle = false,
}: SourceListProps) {
  const [expanded, setExpanded] = useState(defaultExpanded)

  if (citations.length === 0) return null

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="inline-flex items-center gap-1 text-[11px] opacity-65 hover:opacity-100 transition-opacity py-1"
      >
        <ChevronRight
          size={12}
          className={`transition-transform duration-150 ${expanded ? 'rotate-90' : ''}`}
        />
        <span>
          Sources ({citations.length})
        </span>
      </button>

      {expanded && (
        <div className="mt-1.5 space-y-1.5">
          {citations.map((c) => (
            <SourceCard
              key={`${c.documentId}-${c.n}-${c.chunkOrdinal}`}
              citation={c}
              onNavigate={onNavigate}
              showBookTitle={showBookTitle}
            />
          ))}
        </div>
      )}
    </div>
  )
}
