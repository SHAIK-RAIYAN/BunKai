import { ChevronUp } from 'lucide-react'
import { motion, useReducedMotion, type PanInfo } from 'motion/react'
import { useEffect, useState, type ReactNode } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { getAskSurfaceClasses } from './themeTokens'

interface AskMobileSheetProps {
  isCollapsed: boolean
  miniBarLabel: string | null
  onExpand: () => void
  onClose: () => void
  children: ReactNode
}

export function AskMobileSheet({
  isCollapsed,
  miniBarLabel,
  onExpand,
  onClose,
  children,
}: AskMobileSheetProps) {
  const { currentTheme } = useTheme()
  const s = getAskSurfaceClasses(currentTheme)
  const reduceMotion = useReducedMotion()
  const [kbOffset, setKbOffset] = useState(0)

  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const onResize = () => {
      const diff = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
      setKbOffset(diff)
    }
    vv.addEventListener('resize', onResize)
    return () => vv.removeEventListener('resize', onResize)
  }, [])

  if (isCollapsed) {
    return (
      <button
        type="button"
        onClick={onExpand}
        className={`fixed inset-x-3 bottom-3 h-12 z-50 rounded-full border px-4 flex items-center justify-between gap-2 backdrop-blur-xl ${s.panel}`}
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      >
        <span className="text-xs font-medium truncate">
          Ask · {miniBarLabel || 'Return to answer'}
        </span>
        <ChevronUp size={16} className="shrink-0 opacity-75" />
      </button>
    )
  }

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 600) {
      onClose()
    }
  }

  return (
    <>
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/40 backdrop-blur-xs z-40"
        aria-hidden="true"
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Ask"
        initial={reduceMotion ? false : { y: '100%' }}
        animate={{ y: 0 }}
        exit={reduceMotion ? undefined : { y: '100%' }}
        transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.4 }}
        onDragEnd={handleDragEnd}
        className={`fixed inset-x-0 bottom-0 h-[92dvh] rounded-t-2xl border-t flex flex-col overflow-hidden z-50 ${s.panel}`}
        style={{
          paddingBottom:
            kbOffset > 0 ? `${kbOffset}px` : 'env(safe-area-inset-bottom)',
        }}
      >
        <div className="pt-2 pb-1 flex justify-center shrink-0 cursor-grab active:cursor-grabbing">
          <div className="h-1 w-9 rounded-full bg-current/20" />
        </div>
        {children}
      </motion.div>
    </>
  )
}
