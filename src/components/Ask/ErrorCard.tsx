import { RotateCcw, SlidersHorizontal, TriangleAlert, WifiOff } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'
import { getAskSurfaceClasses } from './themeTokens'

interface ErrorCardProps {
  code: string
  message: string
  onRetry?: () => void
  onOpenSettings?: () => void
  onSearchPassages?: () => void
}

export function ErrorCard({
  code,
  message,
  onRetry,
  onOpenSettings,
  onSearchPassages,
}: ErrorCardProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)
  const isOffline = code === 'OFFLINE' || code === 'CORS_OR_NETWORK'

  return (
    <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.04] p-3.5 space-y-2.5">
      <div className="flex items-start gap-2">
        {isOffline ? (
          <WifiOff size={14} className="shrink-0 mt-0.5 text-rose-500" />
        ) : (
          <TriangleAlert size={14} className="shrink-0 mt-0.5 text-rose-500" />
        )}
        <p className="text-[12.5px] leading-relaxed">{message}</p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[11.5px] font-medium transition-colors ${s.pillIdle}`}
          >
            <RotateCcw size={11} />
            <span>Try again</span>
          </button>
        )}
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[11.5px] font-medium transition-colors ${s.pillIdle}`}
          >
            <SlidersHorizontal size={11} />
            <span>AI Settings</span>
          </button>
        )}
        {onSearchPassages && (
          <button
            type="button"
            onClick={onSearchPassages}
            className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[11.5px] font-medium transition-colors ${s.pillIdle}`}
          >
            <span>Search passages instead</span>
          </button>
        )}
      </div>
    </div>
  )
}
