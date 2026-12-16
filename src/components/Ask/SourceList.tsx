import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useTheme } from '../../context/ThemeContext'
import type { Citation } from '../../rag/types'
import { SourceCard } from './SourceCard'
import { getAskSurfaceClasses } from './themeTokens'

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
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)
  const [expanded, setExpanded] = useState(defaultExpanded)

  if (citations.length === 0) return null

  return (
    <div className="pt-1">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className={`inline-flex items-center gap-1 text-[11.5px] font-medium py-0.5 transition-colors ${s.muted} hover:text-current`}
      >
        <ChevronRight
          size={12}
          className={`transition-transform duration-150 ${expanded ? 'rotate-90' : ''}`}
        />
        <span>
          {citations.length} {citations.length === 1 ? 'source' : 'sources'}
        </span>
      </button>

      {expanded && (
        <div className={`mt-1.5 border-t pt-1 divide-y divide-current/[0.06] ${s.border}`}>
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
