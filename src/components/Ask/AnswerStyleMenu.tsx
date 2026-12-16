import { Check } from 'lucide-react'
import { useEffect } from 'react'
import { useTheme } from '../../context/ThemeContext'
import type { AnswerStyle } from '../../rag/types'
import { getAskSurfaceClasses } from './themeTokens'

const STYLES: Array<{ id: AnswerStyle; label: string; desc: string }> = [
  { id: 'concise', label: 'Concise', desc: '1–4 sentences' },
  { id: 'detailed', label: 'Detailed', desc: 'Thorough paragraphs' },
  { id: 'simple', label: 'Explain simply', desc: 'Plain everyday words' },
  { id: 'exam', label: 'Exam-ready', desc: 'Summary + bullet points' },
]

interface AnswerStyleMenuProps {
  value: AnswerStyle
  onSelect: (style: AnswerStyle) => void
  onClose: () => void
}

export function AnswerStyleMenu({ value, onSelect, onClose }: AnswerStyleMenuProps) {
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

  return (
    <div
      role="menu"
      aria-label="Answer style"
      className={`absolute bottom-full right-0 mb-2 w-52 rounded-xl border p-1.5 backdrop-blur-xl z-40 space-y-0.5 ${s.panel}`}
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
          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left text-xs ${s.rowHover}`}
        >
          <div>
            <div className="font-medium">{st.label}</div>
            <div className="text-[10px] opacity-55">{st.desc}</div>
          </div>
          {value === st.id && <Check size={13} />}
        </button>
      ))}
    </div>
  )
}
