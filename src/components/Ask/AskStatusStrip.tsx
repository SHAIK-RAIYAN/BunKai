import { Eye, EyeOff } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'
import type { IngestProgressSnapshot } from '../../rag/ingest/ingestController'
import type { RagDocRecord } from '../../rag/types'
import { DynamicNumber } from '../UI/DynamicNumber'
import { getAskSurfaceClasses } from './themeTokens'

interface AskStatusStripProps {
  doc: RagDocRecord | null
  snapshot: IngestProgressSnapshot | null
  effectiveStatus: string
  isPreparing: boolean
  percent: number
  spoilerGuard: boolean
  onToggleSpoiler: () => void
  onPrepare: () => void
  onPause: () => void
  onResume: () => void
  onCancel: () => void
  onRebuild: () => void
  onEnableOcr?: () => void
}

const STAGE_LABEL: Record<string, string> = {
  extracting: 'Reading chapters',
  chunking: 'Structuring passages',
  embedding: 'Understanding passages',
  saving: 'Saving',
}

export function AskStatusStrip({
  doc,
  snapshot,
  effectiveStatus,
  isPreparing,
  percent,
  spoilerGuard,
  onToggleSpoiler,
  onPrepare,
  onPause,
  onResume,
  onCancel,
  onRebuild,
  onEnableOcr,
}: AskStatusStripProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)

  return (
    <div className={`relative px-4 py-2 text-[11px] border-b ${s.strip}`}>
      <div className="flex items-center justify-between gap-2">
        {isPreparing && (
          <>
            <span className="flex items-center gap-1.5 truncate">
              <span className="h-2 w-2 rounded-full bg-current opacity-60 animate-pulse" />
              <span className="truncate">
                Preparing…{' '}
                <span className="font-mono tabular-nums">
                  <DynamicNumber value={percent} suffix="%" />
                </span>
                {snapshot?.stage && STAGE_LABEL[snapshot.stage]
                  ? ` · ${STAGE_LABEL[snapshot.stage]}`
                  : ''}
              </span>
            </span>
            <span className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onPause}
                className="opacity-70 hover:opacity-100 underline-offset-2 hover:underline"
              >
                Pause
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="opacity-70 hover:opacity-100 text-rose-500"
              >
                Cancel
              </button>
            </span>
          </>
        )}

        {!isPreparing && effectiveStatus === 'paused' && (
          <>
            <span className="truncate opacity-80">
              ◑ Paused at <span className="font-mono tabular-nums">{percent}%</span>
            </span>
            <button
              type="button"
              onClick={onResume}
              className={`h-7 px-3 text-[11px] font-medium rounded-lg ${s.primaryBtn}`}
            >
              Resume
            </button>
          </>
        )}

        {!isPreparing && effectiveStatus === 'outdated' && (
          <>
            <span className="truncate text-amber-500">▲ Index outdated</span>
            <button
              type="button"
              onClick={onRebuild}
              className={`h-7 px-3 text-[11px] font-medium rounded-lg ${s.primaryBtn}`}
            >
              Rebuild
            </button>
          </>
        )}

        {!isPreparing && effectiveStatus === 'failed' && (
          <>
            <span className="truncate text-rose-500">
              ✕ Preparation failed
            </span>
            <button
              type="button"
              onClick={onPrepare}
              className={`h-7 px-3 text-[11px] font-medium rounded-lg ${s.primaryBtn}`}
            >
              Retry
            </button>
          </>
        )}

        {!isPreparing && effectiveStatus === 'ready' && (
          <>
            <span className="flex items-center gap-1.5 truncate">
              <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
              <span className="truncate">
                Ready ·{' '}
                <span className="font-mono tabular-nums">
                  {(doc?.chunkCount ?? 0).toLocaleString()}
                </span>{' '}
                passages
                {doc && doc.scannedPages.length > 0 && doc.ocrPages.length === 0
                  ? ` · ${doc.scannedPages.length} scanned skipped`
                  : ''}
              </span>
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              {doc && doc.scannedPages.length > 0 && doc.ocrPages.length === 0 && onEnableOcr && (
                <button
                  type="button"
                  onClick={onEnableOcr}
                  className={`h-6 px-2 text-[10px] font-medium rounded-lg ${s.primaryBtn}`}
                >
                  Enable OCR
                </button>
              )}
              <button
                type="button"
                onClick={onToggleSpoiler}
                aria-pressed={spoilerGuard}
                title="Only use passages up to your current reading position"
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium transition-colors shrink-0 ${
                  spoilerGuard ? s.pillSelected : s.pillIdle
                }`}
              >
                {spoilerGuard ? <EyeOff size={11} /> : <Eye size={11} />}
                <span>{spoilerGuard ? 'Spoilers off' : 'Spoilers on'}</span>
              </button>
            </div>
          </>
        )}

        {!isPreparing && effectiveStatus === 'none' && (
          <>
            <span className="truncate opacity-75">
              ○ Not prepared for questions
            </span>
            <button
              type="button"
              onClick={onPrepare}
              className={`h-7 px-3 text-[11px] font-medium rounded-lg shrink-0 active:scale-[0.97] ${s.primaryBtn}`}
            >
              Prepare
            </button>
          </>
        )}
      </div>

      {isPreparing && (
        <div className="absolute inset-x-0 bottom-0 h-0.5 bg-current/10">
          <div
            className={`h-full transition-[width] duration-200 ${
              s.isLight ? 'bg-zinc-900' : 'bg-white'
            }`}
            style={{ width: `${percent}%` }}
          />
        </div>
      )}
    </div>
  )
}
