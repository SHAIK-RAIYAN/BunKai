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
    <div className="space-y-3">
      <div className="space-y-1">
        <p className="text-[13.5px] font-medium">
          No clear answer found in these passages.
        </p>
        {detail && (
          <p className={`text-[12.5px] leading-relaxed ${s.muted}`}>{detail}</p>
        )}
      </div>

      {closestPassages.length > 0 && (
        <div className={`border-t pt-2 space-y-1 ${s.border}`}>
          <div className={`px-2.5 text-[11px] font-medium ${s.faint}`}>
            Closest passages
          </div>
          <div className="divide-y divide-current/[0.06]">
            {closestPassages.slice(0, 3).map((c) => (
              <SourceCard
                key={`${c.n}-${c.chunkOrdinal}`}
                citation={c}
                onNavigate={onNavigateCitation}
              />
            ))}
          </div>
        </div>
      )}

      {onRephrase && (
        <div className="flex flex-wrap gap-1.5">
          {['Summarize key names', 'Try broader keywords'].map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => onRephrase(chip)}
              className={`px-2.5 py-1 rounded-full text-[11.5px] transition-colors ${s.pillIdle}`}
            >
              {chip}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
