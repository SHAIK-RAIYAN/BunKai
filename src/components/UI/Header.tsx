import { MessageSquareText } from 'lucide-react'
import { motion } from 'motion/react'
import { askLauncherState } from '../../rag/state/askLauncherState'
import { AnimatedSettingsIcon, AnimatedSidebarIcon } from './Icons'

interface HeaderProps {
  title?: string
  format?: 'epub' | 'pdf'
  onToggleSidebar: () => void
  onToggleSettings: () => void
  onToggleImmersive?: () => void
  showBackButton?: boolean
  onBackToLibrary?: () => void
  onBackToHome?: () => void
  sidebarOpen?: boolean
}

export function Header({
  title,
  format,
  onToggleSidebar,
  onToggleSettings,
  onToggleImmersive,
  showBackButton,
  onBackToLibrary,
  onBackToHome,
  sidebarOpen = false,
}: HeaderProps) {
  return (
    <motion.header
      initial={{ y: -16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
      className="fixed top-0 left-0 right-0 h-14 flex items-center justify-between px-4 z-40 backdrop-blur-md border-b transition-colors select-none"
      style={{
        backgroundColor: 'var(--header-bg)',
        borderColor: 'var(--border-color)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Left: Sidebar Toggle & Back Action */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        {showBackButton && (
          <button
            onClick={onToggleSidebar}
            className="p-2 rounded-lg opacity-80 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-transform active:scale-[0.96] transition-colors"
            aria-label="Toggle contents sidebar"
            title="Table of Contents"
          >
            <AnimatedSidebarIcon size={18} isOpen={sidebarOpen} />
          </button>
        )}

        {showBackButton && onBackToLibrary && (
          <button
            onClick={onBackToLibrary}
            className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-medium opacity-80 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-transform active:scale-[0.96] transition-colors"
            title="Back to library"
            aria-label="Back to library"
          >
            <svg
              className="w-3.5 h-3.5 shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              strokeWidth="2"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            <span className="hidden sm:inline">Library</span>
          </button>
        )}

        {!showBackButton && onBackToHome && (
          <button
            onClick={onBackToHome}
            className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-medium opacity-80 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-transform active:scale-[0.96] transition-colors"
            title="Back to home page"
            aria-label="Back to home page"
          >
            <svg
              className="w-3.5 h-3.5 shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              strokeWidth="2"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            <span className="hidden sm:inline">Home</span>
          </button>
        )}
      </div>

      {/* Center: Title / Logo */}
      <div className="flex-1 min-w-0 flex items-center justify-center overflow-hidden px-2">
        {title ? (
          <div className="flex items-center justify-center gap-1.5 min-w-0 max-w-full sm:max-w-[260px] md:max-w-[320px] overflow-hidden whitespace-nowrap">
            {format && (
              <span className="shrink-0 text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 opacity-70">
                {format}
              </span>
            )}
            <h1
              className="text-xs font-medium truncate whitespace-nowrap min-w-0 opacity-90"
              style={{ whiteSpace: 'nowrap', textWrap: 'nowrap' }}
              title={title}
            >
              {title}
            </h1>
          </div>
        ) : (
          <div
            onClick={onBackToHome}
            className="flex items-center gap-2 cursor-pointer group whitespace-nowrap"
            title="Return to Home"
          >
            <img src="/Bunkai-Chi-logo.png" alt="BunKai Logo" className="h-5 w-5 shrink-0 transition-transform group-hover:scale-105" />
            <span className="text-sm font-semibold tracking-wide whitespace-nowrap">BunKai</span>
          </div>
        )}
      </div>

      {/* Right: Ask (md+), Immersive Mode & Settings Toggle */}
      <div className="flex items-center gap-1 shrink-0">
        {showBackButton && (
          <button
            type="button"
            onClick={() => askLauncherState.toggleAsk()}
            className="hidden md:inline-flex p-2 rounded-lg opacity-80 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-transform active:scale-[0.96] transition-colors"
            aria-label="Open Ask (questions about this book)"
            title="Ask this book (Ctrl+K)"
          >
            <MessageSquareText size={18} />
          </button>
        )}
        {showBackButton && onToggleImmersive && (
          <button
            onClick={onToggleImmersive}
            className="p-2 rounded-lg opacity-80 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-transform active:scale-[0.96] transition-colors"
            aria-label="Enter fullscreen reading mode"
            title="Reading Mode (Fullscreen)"
          >
            {/* Expand / Maximize Icon */}
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              strokeWidth="2"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"
              />
            </svg>
          </button>
        )}

        <button
          onClick={onToggleSettings}
          className="p-2 rounded-lg opacity-80 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-transform active:scale-[0.96] transition-colors"
          aria-label="Open reading settings"
          title="Settings"
        >
          <AnimatedSettingsIcon size={18} />
        </button>
      </div>
    </motion.header>
  )
}
