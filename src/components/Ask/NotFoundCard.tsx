import { useTheme } from '../../context/ThemeContext'
import type { Citation } from '../../rag/types'
import { SourceCard } from './SourceCard'
import { getAskSurfaceClasses } from './themeTokens'

interface NotFoundCardProps {
  detail?: string
  closestPassages?: Citation[]
  onNavigateCitation: (citation: Citation) => void
  onRephrase?: (hint: string) => void
}

export function NotFoundCard({
  detail,
  closestPassages = [],
  onNavigateCitation,
  onRephrase,
}: NotFoundCardProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)

  return (
    <div className={`rounded-xl border p-3.5 space-y-2.5 ${s.card}`}>
      <p className="text-[13px] font-medium">I couldn&apos;t find this in the book.</p>
      {detail && <p className="text-[12px] opacity-75 leading-relaxed">{detail}</p>}

      {closestPassages.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <div className="text-[10px] font-mono uppercase tracking-wider opacity-40">
            Closest passages
          </div>
          {closestPassages.slice(0, 3).map((c) => (
            <SourceCard
              key={`${c.n}-${c.chunkOrdinal}`}
              citation={c}
              onNavigate={onNavigateCitation}
            />
          ))}
        </div>
      )}

      {onRephrase && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {['Summarize key names', 'Try broader keywords'].map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => onRephrase(chip)}
              className={`px-2.5 py-1 rounded-full text-[11px] transition-colors ${s.pillIdle}`}
            >
              {chip}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
