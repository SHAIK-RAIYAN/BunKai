import { Check } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTheme } from '../../context/ThemeContext'
import type { AnswerStyle } from '../../rag/types'
import { getAskSurfaceClasses } from './themeTokens'

const STYLES: Array<{ id: AnswerStyle; label: string; desc: string }> = [
  { id: 'concise', label: 'Concise', desc: 'Short, direct answers' },
  { id: 'detailed', label: 'Detailed', desc: 'Thorough explanations' },
  { id: 'simple', label: 'Simple', desc: 'Plain everyday language' },
  { id: 'exam', label: 'Study notes', desc: 'Structured key takeaways' },
]

interface AnswerStyleMenuProps {
  value: AnswerStyle
  onSelect: (style: AnswerStyle) => void
  onClose: () => void
}

export function AnswerStyleMenu({ value, onSelect, onClose }: AnswerStyleMenuProps) {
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

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Answer style"
      className={`absolute bottom-full right-3 mb-2 w-52 rounded-xl border p-1.5 z-40 space-y-0.5 ${s.popover}`}
    >
      {STYLES.map((st) => (
        <button
          key={st.id}
          type="button"
          role="menuitemradio"
          aria-checked={value === st.id}
          onClick={() => {
            onSelect(st.id)
            onClose()
          }}
          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-[12px] transition-colors ${s.rowHover}`}
        >
          <div>
            <div className="font-medium">{st.label}</div>
            <div className={`text-[11px] ${s.faint}`}>{st.desc}</div>
          </div>
          {value === st.id && <Check size={13} />}
        </button>
      ))}
    </div>
  )
}
