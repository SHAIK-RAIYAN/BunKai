import { MessageSquareText } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { askLauncherState } from '../../rag/state/askLauncherState'

export function AskSelectionPill() {
  const { currentTheme } = useTheme()
  const isOled = currentTheme === 'oled'
  const isLight = currentTheme === 'light'

  const snap = useSyncExternalStore(
    askLauncherState.subscribe,
    askLauncherState.getSnapshot,
    askLauncherState.getSnapshot,
  )

  if (!snap.pendingSelection || snap.isOpen) return null

  return (
    <button
      type="button"
      onClick={() => askLauncherState.openAsk()}
      className={`h-10 px-3 rounded-full border text-[12px] font-medium flex items-center gap-1.5 shadow-lg backdrop-blur-md transition-colors active:scale-[0.96] ${
        isOled
          ? 'bg-black text-zinc-100 border-white/20 hover:border-white/40'
          : isLight
            ? 'bg-white text-zinc-900 border-zinc-300 hover:border-zinc-500'
            : 'bg-zinc-950 text-zinc-100 border-zinc-700 hover:border-zinc-500'
      }`}
    >
      <MessageSquareText size={13} strokeWidth={1.8} className="shrink-0 opacity-80" />
      <span>Ask selection</span>
    </button>
  )
}
