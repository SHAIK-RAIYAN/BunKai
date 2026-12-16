import { ArrowUpRight } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'
import type { Citation } from '../../rag/types'
import { getAskSurfaceClasses } from './themeTokens'

interface SourceCardProps {
  citation: Citation
  onNavigate: (citation: Citation) => void
  showBookTitle?: boolean
}

export function SourceCard({
  citation,
  onNavigate,
  showBookTitle = false,
}: SourceCardProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)

  return (
    <button
      type="button"
      onClick={() => onNavigate(citation)}
      className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors active:scale-[0.99] flex items-start justify-between gap-2.5 group ${s.rowHover}`}
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className={`flex items-center gap-1.5 text-[11.5px] ${s.muted}`}>
          <span className="font-mono text-[10.5px] tabular-nums shrink-0 opacity-75">
            [{citation.n}]
          </span>
          {showBookTitle && (
            <span className="truncate font-medium">{citation.bookTitle} ·</span>
          )}
          <span className="truncate font-medium">{citation.label}</span>
          {citation.source === 'ocr' && (
            <span className={`text-[10px] opacity-70`}>· scanned</span>
          )}
        </div>
        <p className="font-serif italic text-[12.5px] opacity-80 line-clamp-2 leading-snug">
          “{citation.snippet}”
        </p>
      </div>
      <ArrowUpRight
        size={13}
        className="shrink-0 mt-0.5 opacity-35 group-hover:opacity-90 transition-opacity"
      />
    </button>
  )
}
