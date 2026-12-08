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
      className={`h-10 px-3 rounded-full border text-xs font-medium flex items-center gap-1.5 shadow-lg backdrop-blur-md transition-colors active:scale-[0.97] ${
        isOled
          ? 'bg-black text-zinc-200 border-white/15 hover:border-white/35'
          : isLight
            ? 'bg-white text-zinc-800 border-zinc-300 hover:border-zinc-400'
            : 'bg-zinc-950 text-zinc-200 border-zinc-800 hover:border-zinc-700'
      }`}
    >
      <MessageSquareText size={13} />
      <span>Ask about selection</span>
    </button>
  )
}
