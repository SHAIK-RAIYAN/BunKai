import { Check, ChevronDown, Search } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { getAskSurfaceClasses } from './themeTokens'

export interface SelectOption<T extends string = string> {
  value: T
  label: string
  description?: string
  badge?: string
  badgeTone?: 'success' | 'neutral'
  disabled?: boolean
}

interface SelectDropdownProps<T extends string = string> {
  label?: string
  headerAction?: ReactNode
  value: T
  options: SelectOption<T>[]
  placeholder?: string
  disabled?: boolean
  searchableThreshold?: number
  onChange: (value: T) => void
  className?: string
}

export function SelectDropdown<T extends string = string>({
  label,
  headerAction,
  value,
  options,
  placeholder = 'Select an option…',
  disabled = false,
  searchableThreshold = 9,
  onChange,
  className = '',
}: SelectDropdownProps<T>) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)
  const labelId = useId()
  const rootRef = useRef<HTMLDivElement | null>(null)
  const searchRef = useRef<HTMLInputElement | null>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q) ||
        (o.description && o.description.toLowerCase().includes(q)),
    )
  }, [options, query])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
        setQuery('')
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
        setQuery('')
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const showSearch = options.length >= searchableThreshold

  return (
    <div ref={rootRef} className={`relative space-y-1.5 ${className}`}>
      {(label || headerAction) && (
        <div className="flex items-center justify-between gap-2">
          {label && (
            <label id={labelId} className={`text-[12px] font-medium ${s.muted}`}>
              {label}
            </label>
          )}
          {headerAction}
        </div>
      )}

      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={label ? labelId : undefined}
        onClick={() => {
          if (disabled) return
          const next = !open
          setOpen(next)
          if (!next) {
            setQuery('')
          } else if (showSearch) {
            window.setTimeout(() => searchRef.current?.focus(), 20)
          }
        }}
        className={`w-full min-h-9 px-3 py-1.5 rounded-xl border flex items-center justify-between gap-2 text-left text-[12.5px] transition-colors disabled:opacity-45 ${s.inputShell}`}
      >
        <span className="min-w-0 flex-1 flex items-center gap-2">
          <span className="truncate font-medium">
            {selected ? selected.label : placeholder}
          </span>
          {selected?.badge && (
            <span
              className={`shrink-0 text-[10.5px] px-1.5 py-0.5 rounded-md ${
                selected.badgeTone === 'success'
                  ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                  : s.pillIdle
              }`}
            >
              {selected.badge}
            </span>
          )}
        </span>
        <ChevronDown
          size={14}
          className={`shrink-0 transition-transform duration-150 ${s.faint} ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-labelledby={label ? labelId : undefined}
          className={`absolute left-0 right-0 top-full mt-1.5 rounded-xl border p-1.5 z-50 ${s.popover}`}
        >
          {showSearch && (
            <div className={`mb-1.5 px-2.5 h-8 rounded-lg border flex items-center gap-1.5 ${s.inputShell}`}>
              <Search size={12} className={`shrink-0 ${s.faint}`} />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter options…"
                className="w-full bg-transparent text-[16px] sm:text-[12px] focus:outline-none"
              />
            </div>
          )}

          <div className="max-h-56 overflow-y-auto space-y-0.5">
            {filtered.length === 0 ? (
              <div className={`px-2.5 py-3 text-[12px] text-center ${s.faint}`}>
                No matching options
              </div>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt.value === value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    onClick={() => {
                      if (opt.disabled) return
                      onChange(opt.value)
                      setOpen(false)
                      setQuery('')
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors disabled:opacity-40 ${
                      isSelected
                        ? s.isLight
                          ? 'bg-zinc-100'
                          : 'bg-white/[0.08]'
                        : s.rowHover
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[12.5px] font-medium truncate">
                          {opt.label}
                        </span>
                        {opt.badge && (
                          <span
                            className={`shrink-0 text-[10px] px-1.5 py-0.5 rounded-md ${
                              opt.badgeTone === 'success'
                                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                                : s.pillIdle
                            }`}
                          >
                            {opt.badge}
                          </span>
                        )}
                      </div>
                      {opt.description && (
                        <div className={`text-[11px] truncate mt-0.5 ${s.faint}`}>
                          {opt.description}
                        </div>
                      )}
                    </div>
                    {isSelected && <Check size={13} className="shrink-0" />}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
