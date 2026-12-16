import { Check, EyeOff } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTheme } from '../../context/ThemeContext'
import type { AskScope, RagDocRecord } from '../../rag/types'
import { getAskSurfaceClasses } from './themeTokens'

interface ScopeMenuProps {
  documentId: string | null
  currentUnitIndex: number | null
  currentUnitLabel: string | null
  scope: AskScope | null
  readyDocs: RagDocRecord[]
  spoilerGuard?: boolean
  onToggleSpoiler?: () => void
  onSelect: (scope: AskScope) => void
  onClose: () => void
  placement?: 'header' | 'composer'
}

export function ScopeMenu({
  documentId,
  currentUnitIndex,
  currentUnitLabel,
  scope,
  readyDocs,
  spoilerGuard = false,
  onToggleSpoiler,
  onSelect,
  onClose,
  placement = 'header',
}: ScopeMenuProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onPointerDown)
    }
  }, [onClose])

  const selectedDocIds =
    scope?.kind === 'library'
      ? scope.documentIds
      : documentId
        ? [documentId]
        : []

  const toggleLibraryDoc = (id: string) => {
    const next = selectedDocIds.includes(id)
      ? selectedDocIds.filter((d) => d !== id)
      : [...selectedDocIds, id].slice(0, 10)
    if (next.length > 0) {
      onSelect({ kind: 'library', documentIds: next })
    }
  }

  const posClass =
    placement === 'header'
      ? 'top-full left-4 mt-1'
      : 'bottom-full left-0 mb-2'

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Reading scope"
      className={`absolute ${posClass} w-64 rounded-xl border p-1.5 z-40 space-y-0.5 ${s.popover}`}
    >
      {documentId && (
        <>
          <button
            type="button"
            role="menuitemradio"
            aria-checked={scope?.kind === 'book'}
            onClick={() => {
              onSelect({ kind: 'book', documentId })
              onClose()
            }}
            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[12px] text-left transition-colors ${s.rowHover}`}
          >
            <span>Entire book</span>
            {scope?.kind === 'book' && <Check size={13} />}
          </button>

          {currentUnitIndex !== null && (
            <button
              type="button"
              role="menuitemradio"
              aria-checked={scope?.kind === 'chapter'}
              onClick={() => {
                onSelect({
                  kind: 'chapter',
                  documentId,
                  unitIndex: currentUnitIndex,
                  label: currentUnitLabel || `Section ${currentUnitIndex + 1}`,
                })
                onClose()
              }}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[12px] text-left transition-colors ${s.rowHover}`}
            >
              <div className="min-w-0">
                <div>This chapter</div>
                {currentUnitLabel && (
                  <div className={`text-[11px] truncate ${s.faint}`}>{currentUnitLabel}</div>
                )}
              </div>
              {scope?.kind === 'chapter' && <Check size={13} className="shrink-0" />}
            </button>
          )}

          {currentUnitIndex !== null && (
            <button
              type="button"
              role="menuitemradio"
              aria-checked={scope?.kind === 'upto'}
              onClick={() => {
                onSelect({
                  kind: 'upto',
                  documentId,
                  maxUnitIndex: currentUnitIndex,
                  label: currentUnitLabel || `Section ${currentUnitIndex + 1}`,
                })
                onClose()
              }}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[12px] text-left transition-colors ${s.rowHover}`}
            >
              <div className="min-w-0">
                <div>Up to where I&apos;ve read</div>
                <div className={`text-[11px] ${s.faint}`}>Avoids later spoilers</div>
              </div>
              {scope?.kind === 'upto' && <Check size={13} className="shrink-0" />}
            </button>
          )}

          {scope?.kind === 'book' && onToggleSpoiler && (
            <div className={`pt-1 mt-1 border-t ${s.border}`}>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={spoilerGuard}
                onClick={onToggleSpoiler}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[12px] text-left transition-colors ${s.rowHover}`}
              >
                <span className="flex items-center gap-1.5">
                  <EyeOff size={12} className="opacity-70" />
                  <span>Hide later spoilers</span>
                </span>
                <span
                  className={`text-[11px] font-medium ${
                    spoilerGuard ? 'text-emerald-600 dark:text-emerald-400' : s.faint
                  }`}
                >
                  {spoilerGuard ? 'On' : 'Off'}
                </span>
              </button>
            </div>
          )}
        </>
      )}

      {readyDocs.length > 1 && (
        <div className={`pt-1.5 mt-1 border-t ${s.border}`}>
          <div className={`px-2.5 py-1 text-[11px] ${s.faint}`}>
            Include other books
          </div>
          <div className="max-h-36 overflow-y-auto space-y-0.5">
            {readyDocs.map((d) => {
              const checked =
                scope?.kind === 'library' && scope.documentIds.includes(d.documentId)
              return (
                <button
                  key={d.documentId}
                  type="button"
                  onClick={() => toggleLibraryDoc(d.documentId)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[12px] text-left transition-colors ${s.rowHover}`}
                >
                  <span className="truncate">{d.title}</span>
                  {checked && <Check size={12} className="shrink-0" />}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
