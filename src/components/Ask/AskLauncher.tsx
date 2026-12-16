import { MessageSquareText, X } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useSyncExternalStore } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { askLauncherState } from '../../rag/state/askLauncherState'

export function AskLauncher() {
  const { currentTheme } = useTheme()
  const reduceMotion = useReducedMotion()
  const isOled = currentTheme === 'oled'
  const isLight = currentTheme === 'light'

  const snap = useSyncExternalStore(
    askLauncherState.subscribe,
    askLauncherState.getSnapshot,
    askLauncherState.getSnapshot,
  )

  const isOpen = snap.isOpen && !snap.isMobileCollapsed
  const progress = snap.indexProgress
  const percent =
    progress !== null ? Math.round(Math.max(0, Math.min(1, progress)) * 100) : null

  return (
    <motion.button
      type="button"
      onClick={() => askLauncherState.toggleAsk()}
      whileTap={reduceMotion ? undefined : { scale: 0.96 }}
      transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
      className={`relative inline-flex items-center justify-center gap-1.5 h-10 ${
        isOpen ? 'w-10' : 'px-3.5'
      } rounded-full border shadow-lg backdrop-blur-md transition-colors text-[12px] font-medium tracking-[-0.01em] ${
        isOpen
          ? isLight
            ? 'bg-zinc-900 text-white border-zinc-900'
            : 'bg-white text-zinc-950 border-white'
          : isOled
            ? 'bg-black text-zinc-200 border-white/15 hover:border-white/35 hover:text-white'
            : isLight
              ? 'bg-white text-zinc-800 border-zinc-300/90 hover:border-zinc-400 hover:text-zinc-950'
              : 'bg-zinc-950 text-zinc-200 border-zinc-800 hover:border-zinc-700 hover:text-white'
      }`}
      aria-label={isOpen ? 'Close Ask' : 'Ask about this book'}
      title={
        isOpen
          ? 'Close Ask (Esc)'
          : percent !== null
            ? `Preparing book (${percent}%) — Click to open Ask`
            : 'Ask about this book (Ctrl+K)'
      }
    >
      {isOpen ? (
        <X size={15} strokeWidth={2} />
      ) : (
        <>
          <MessageSquareText size={14} strokeWidth={1.8} className="shrink-0 opacity-85" />
          <span>Ask</span>
          {percent !== null && (
            <span className="font-mono text-[10px] tabular-nums opacity-60">
              {percent}%
            </span>
          )}
          {snap.isStreaming && (
            <span
              className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"
              aria-hidden="true"
            />
          )}
        </>
      )}
    </motion.button>
  )
}
