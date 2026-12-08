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
    <div className={`rounded-xl border p-3.5 space-y-2.5 border-rose-500/30 bg-rose-500/5`}>
      <div className="flex items-start gap-2 text-rose-500">
        {isOffline ? (
          <WifiOff size={15} className="shrink-0 mt-0.5" />
        ) : (
          <TriangleAlert size={15} className="shrink-0 mt-0.5" />
        )}
        <p className="text-[12.5px] leading-snug text-current">{message}</p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium ${s.pillIdle}`}
          >
            <RotateCcw size={11} />
            Retry
          </button>
        )}
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium ${s.pillIdle}`}
          >
            <SlidersHorizontal size={11} />
            AI Settings
          </button>
        )}
        {onSearchPassages && (
          <button
            type="button"
            onClick={onSearchPassages}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium ${s.pillIdle}`}
          >
            Find passages instead
          </button>
        )}
      </div>
    </div>
  )
}
