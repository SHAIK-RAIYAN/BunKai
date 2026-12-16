import { MessageSquareText, X } from 'lucide-react'
import { motion } from 'motion/react'
import { useSyncExternalStore } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { askLauncherState } from '../../rag/state/askLauncherState'

export function AskLauncher() {
  const { currentTheme } = useTheme()
  const isOled = currentTheme === 'oled'
  const isLight = currentTheme === 'light'

  const snap = useSyncExternalStore(
    askLauncherState.subscribe,
    askLauncherState.getSnapshot,
    askLauncherState.getSnapshot,
  )

  const isOpen = snap.isOpen && !snap.isMobileCollapsed
  const progress = snap.indexProgress

  const radius = 18
  const circumference = 2 * Math.PI * radius
  const dashOffset =
    progress !== null ? circumference * (1 - Math.max(0, Math.min(1, progress))) : 0

  return (
    <motion.button
      type="button"
      onClick={() => askLauncherState.toggleAsk()}
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      className={`relative flex items-center justify-center h-10 w-10 rounded-full border shadow-lg backdrop-blur-md transition-colors text-xs font-medium ${
        isOpen
          ? isLight
            ? 'bg-zinc-900 text-white border-zinc-900'
            : 'bg-white text-zinc-950 border-white'
          : isOled
            ? 'bg-black text-zinc-200 border-white/15 hover:border-white/35 hover:text-white'
            : isLight
              ? 'bg-white text-zinc-800 border-zinc-300 hover:border-zinc-400 hover:text-black'
              : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-zinc-700 hover:text-white'
      }`}
      aria-label={isOpen ? 'Close Ask panel' : 'Open Ask (questions about this book)'}
      title="Ask this book (Ctrl+K)"
    >
      {progress !== null && (
        <svg
          className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
          viewBox="0 0 40 40"
          aria-hidden="true"
        >
          <circle
            cx="20"
            cy="20"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.6"
            strokeWidth="2"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
          />
        </svg>
      )}

      {snap.isStreaming && !isOpen && (
        <span
          className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-emerald-500"
          aria-hidden="true"
        />
      )}

      {isOpen ? <X size={15} /> : <MessageSquareText size={15} />}
    </motion.button>
  )
}
