import { useState, useEffect } from 'react'
import { motion } from 'motion/react'
import { useTheme } from '../../context/ThemeContext'
import type { ThemeMode } from '../../types'

export interface HomeHeaderProps {
  onOpenLibrary: () => void
}

export function HomeHeader({ onOpenLibrary }: HomeHeaderProps) {
  const { currentTheme, setCurrentTheme } = useTheme()
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const cycleTheme = () => {
    const sequence: ThemeMode[] = ['oled', 'dark', 'light']
    const nextIndex = (sequence.indexOf(currentTheme) + 1) % sequence.length
    setCurrentTheme(sequence[nextIndex])
  }

  return (
    <motion.header
      initial={{ y: -16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 select-none ${
        scrolled
          ? 'backdrop-blur-md border-b py-3 shadow-sm'
          : 'bg-transparent py-5'
      }`}
      style={{
        backgroundColor: scrolled ? 'var(--header-bg)' : 'transparent',
        borderColor: scrolled ? 'var(--border-color)' : 'transparent',
      }}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 flex items-center justify-between">
        {/* Brand Lockup */}
        <div
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="flex items-center gap-2.5 cursor-pointer group"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter') window.scrollTo({ top: 0, behavior: 'smooth' })
          }}
        >
          <img
            src="/Bunkai-Chi-logo.png"
            alt="BunKai"
            className="w-5 h-5 object-contain filter transition-transform group-hover:scale-105"
          />
          <span className="font-mono text-xs font-semibold tracking-widest uppercase text-[var(--text-primary)]">
            BunKai
          </span>
        </div>

        {/* Navigation Anchors */}
        
        {/* Right Action Cluster */}
        <div className="flex items-center gap-3">
          {/* Theme Toggle — single Contrast icon, no text */}
          <button
            onClick={cycleTheme}
            suppressHydrationWarning
            className="w-9 h-9 rounded-lg border border-[var(--border-color)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--text-muted)] transition-all active:scale-[0.95] flex items-center justify-center"
            title={`Current theme: ${currentTheme}. Click to cycle: OLED → Dark → Light`}
            aria-label={`Toggle theme, currently ${currentTheme}`}
          >
            {/* Half-circle contrast icon — inline SVG, no npm dependency */}
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              {/* left half filled */}
              <path d="M12 2a10 10 0 0 0 0 20z" fill="currentColor" stroke="none" />
            </svg>
          </button>

          {/* Primary Action Button */}
          <button
            onClick={onOpenLibrary}
            className="px-3.5 py-1.5 rounded-lg text-xs font-mono font-medium tracking-wider uppercase transition-all duration-200 active:scale-[0.97] flex items-center gap-1.5"
            style={{
              backgroundColor: 'var(--cta-bg)',
              color: 'var(--cta-text)',
            }}
          >
            <span>Library</span>
            <span className="text-xs leading-none">→</span>
          </button>
        </div>
      </div>
    </motion.header>
  )
}
