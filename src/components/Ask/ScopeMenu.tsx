import { Check } from 'lucide-react'
import { useEffect } from 'react'
import { useTheme } from '../../context/ThemeContext'
import type { AskScope, RagDocRecord } from '../../rag/types'
import { getAskSurfaceClasses } from './themeTokens'

interface ScopeMenuProps {
  documentId: string | null
  currentUnitIndex: number | null
  currentUnitLabel: string | null
  scope: AskScope | null
  readyDocs: RagDocRecord[]
  onSelect: (scope: AskScope) => void
  onClose: () => void
}

export function ScopeMenu({
  documentId,
  currentUnitIndex,
  currentUnitLabel,
  scope,
  readyDocs,
  onSelect,
  onClose,
}: ScopeMenuProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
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

  return (
    <div
      role="menu"
      aria-label="Search scope"
      className={`absolute bottom-full left-0 mb-2 w-64 rounded-xl border p-2 backdrop-blur-xl z-40 space-y-1 ${s.panel}`}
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
            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs ${s.rowHover}`}
          >
            <span>This book</span>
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
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs ${s.rowHover}`}
            >
              <span className="truncate">
                This chapter{currentUnitLabel ? ` (${currentUnitLabel})` : ''}
              </span>
              {scope?.kind === 'chapter' && <Check size={13} />}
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
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs ${s.rowHover}`}
            >
              <span>Up to my position (no spoilers)</span>
              {scope?.kind === 'upto' && <Check size={13} />}
            </button>
          )}
        </>
      )}

      {readyDocs.length > 1 && (
        <div className={`pt-1.5 mt-1 border-t ${s.border}`}>
          <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider opacity-40">
            Selected books (max 10)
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
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left ${s.rowHover}`}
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
