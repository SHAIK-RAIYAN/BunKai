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
      className={`w-full text-left p-3 rounded-lg border transition-colors active:scale-[0.99] flex items-start justify-between gap-2.5 group ${s.card} ${s.cardHover}`}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-1.5 text-[11px] opacity-75">
          <span className="font-mono font-medium shrink-0">[{citation.n}]</span>
          {showBookTitle && (
            <span className="truncate font-medium">{citation.bookTitle} ·</span>
          )}
          <span className="truncate">{citation.label}</span>
          {citation.source === 'ocr' && (
            <span className="text-[9px] font-mono uppercase px-1 py-0.2 rounded border border-current/20 opacity-70">
              OCR
            </span>
          )}
        </div>
        <p className="font-serif italic text-[12.5px] opacity-80 line-clamp-2 leading-snug">
          “{citation.snippet}”
        </p>
      </div>
      <ArrowUpRight
        size={14}
        className="shrink-0 mt-0.5 opacity-40 group-hover:opacity-90 transition-opacity"
      />
    </button>
  )
}
