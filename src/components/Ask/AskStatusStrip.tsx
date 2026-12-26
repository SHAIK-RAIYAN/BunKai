import { useState } from 'react'
import { useTheme } from '../../context/ThemeContext'
import type { IngestProgressSnapshot } from '../../rag/ingest/ingestController'
import type { RagDocRecord } from '../../rag/types'
import { getAskSurfaceClasses } from './themeTokens'

interface AskStatusStripProps {
  doc: RagDocRecord | null
  snapshot: IngestProgressSnapshot | null
  effectiveStatus: string
  isPreparing: boolean
  percent: number
  spoilerGuard?: boolean
  onToggleSpoiler?: () => void
  onPrepare: () => void
  onPause: () => void
  onResume: () => void
  onCancel: () => void
  onRebuild: () => void
  onEnableOcr?: () => void
  hideWhenUnprepared?: boolean
}

const STAGE_LABEL: Record<string, string> = {
  extracting: 'Reading chapters',
  chunking: 'Organizing passages',
  embedding: 'Indexing locally',
  saving: 'Saving',
}

export function AskStatusStrip({
  doc,
  snapshot,
  effectiveStatus,
  isPreparing,
  percent,
  onPrepare,
  onPause,
  onResume,
  onCancel,
  onRebuild,
  onEnableOcr,
  hideWhenUnprepared = false,
}: AskStatusStripProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)
  const [showDetails, setShowDetails] = useState(false)

  const needsOcrNotice =
    !isPreparing &&
    effectiveStatus === 'ready' &&
    Boolean(doc && doc.scannedPages.length > 0 && doc.ocrPages.length === 0 && onEnableOcr)

  // Stay invisible when the book is ready and needs no user action.
  if (!isPreparing && effectiveStatus === 'ready' && !needsOcrNotice) {
    return null
  }
  if (!isPreparing && effectiveStatus === 'none' && hideWhenUnprepared) {
    return null
  }

  return (
    <div className={`relative px-4 py-2 text-[12px] border-b ${s.strip}`}>
      <div className="flex items-center justify-between gap-2">
        {isPreparing && (
          <>
            <button
              type="button"
              onClick={() => setShowDetails((v) => !v)}
              className="flex items-center gap-2 min-w-0 text-left"
              title="Toggle indexing details"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70 animate-pulse shrink-0" />
              <span className="truncate font-medium">
                Preparing your book{' '}
                <span className={`font-mono text-[11px] tabular-nums ${s.muted}`}>
                  {percent}%
                </span>
              </span>
            </button>
            <span className="flex items-center gap-2.5 shrink-0 text-[11px]">
              <button
                type="button"
                onClick={onPause}
                className={`${s.muted} hover:text-current transition-colors`}
              >
                Pause
              </button>
              <button
                type="button"
                onClick={onCancel}
                className={`${s.faint} hover:text-rose-500 transition-colors`}
              >
                Cancel
              </button>
            </span>
          </>
        )}

        {!isPreparing && effectiveStatus === 'paused' && (
          <>
            <span className={`truncate ${s.muted}`}>
              Preparation paused · <span className="font-mono tabular-nums">{percent}%</span>
            </span>
            <button
              type="button"
              onClick={onResume}
              className={`h-7 px-3 text-[11px] font-medium rounded-lg shrink-0 active:scale-[0.96] ${s.primaryBtn}`}
            >
              Resume
            </button>
          </>
        )}

        {!isPreparing && effectiveStatus === 'outdated' && (
          <>
            <span className="truncate text-amber-600 dark:text-amber-400">
              Book index needs an update
            </span>
            <button
              type="button"
              onClick={onRebuild}
              className={`h-7 px-3 text-[11px] font-medium rounded-lg shrink-0 active:scale-[0.96] ${s.primaryBtn}`}
            >
              Update
            </button>
          </>
        )}

        {!isPreparing && effectiveStatus === 'failed' && (
          <div className="w-full flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-rose-600 dark:text-rose-400 font-medium">
                Couldn&apos;t prepare this book
              </div>
              {(snapshot?.error || doc?.error?.message) && (
                <p className={`text-[11px] mt-0.5 leading-snug ${s.muted}`}>
                  {snapshot?.error || doc?.error?.message}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onPrepare}
              className={`h-7 px-3 text-[11px] font-medium rounded-lg shrink-0 active:scale-[0.96] ${s.primaryBtn}`}
            >
              Try again
            </button>
          </div>
        )}

        {!isPreparing && needsOcrNotice && doc && onEnableOcr && (
          <>
            <span className={`truncate text-[11px] ${s.muted}`}>
              {doc.scannedPages.length} scanned page
              {doc.scannedPages.length === 1 ? '' : 's'} not searchable yet
            </span>
            <button
              type="button"
              onClick={onEnableOcr}
              className={`h-6 px-2.5 text-[11px] font-medium rounded-md shrink-0 transition-colors ${s.pillIdle}`}
            >
              Read text (OCR)
            </button>
          </>
        )}

        {!isPreparing && effectiveStatus === 'none' && !hideWhenUnprepared && (
          <>
            <span className={`truncate ${s.muted}`}>
              This book isn&apos;t prepared yet
            </span>
            <button
              type="button"
              onClick={onPrepare}
              className={`h-7 px-3 text-[11px] font-medium rounded-lg shrink-0 active:scale-[0.96] ${s.primaryBtn}`}
            >
              Prepare book
            </button>
          </>
        )}
      </div>

      {isPreparing && showDetails && snapshot?.stage && (
        <div className={`mt-1 text-[11px] ${s.faint}`}>
          {STAGE_LABEL[snapshot.stage] ?? snapshot.stage}
          {snapshot.total > 0 ? ` · ${snapshot.done}/${snapshot.total}` : ''}
        </div>
      )}

      {isPreparing && (
        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-current/10">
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
