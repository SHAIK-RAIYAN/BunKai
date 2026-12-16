import { useState } from 'react'
import { useTheme } from '../../context/ThemeContext'
import type { Citation } from '../../rag/types'
import { getAskSurfaceClasses } from './themeTokens'

interface CitationChipProps {
  n: number
  citation?: Citation
  onNavigate?: (citation: Citation) => void
}

export function CitationChip({ n, citation, onNavigate }: CitationChipProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)
  const [hovered, setHovered] = useState(false)

  if (!citation) {
    return (
      <span
        className={`inline-flex items-center justify-center min-w-[17px] h-[17px] px-1 mx-0.5 rounded text-[10px] font-medium tabular-nums align-[1px] opacity-45 ${s.pillIdle}`}
      >
        {n}
      </span>
    )
  }

  return (
    <span
      className="relative inline-block"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        onClick={() => onNavigate?.(citation)}
        className={`inline-flex items-center justify-center min-w-[17px] h-[17px] px-1 mx-0.5 rounded text-[10px] font-medium tabular-nums align-[1px] transition-colors active:scale-[0.95] ${s.pillIdle}`}
        aria-label={`Jump to source ${n}: ${citation.label}`}
      >
        {n}
      </button>

      {hovered && (
        <span
          role="tooltip"
          className={`hidden sm:block absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 w-64 p-2.5 rounded-xl border text-left z-50 pointer-events-none ${s.popover}`}
        >
          <span className={`block text-[11px] font-medium truncate mb-1 ${s.muted}`}>
            {n}. {citation.label}
          </span>
          <span className="block font-serif italic text-[12px] line-clamp-2 leading-snug opacity-90">
            “{citation.snippet}”
          </span>
        </span>
      )}
    </span>
  )
}
