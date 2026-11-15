import { useState, useEffect } from 'react'
import { motion } from 'motion/react'
import { useTheme } from '../../context/ThemeContext'

export interface HomeHeaderProps {
  onOpenLibrary: () => void
  onToggleTheme?: () => void
}

export function HomeHeader({ onOpenLibrary }: HomeHeaderProps) {
  const { currentTheme, setCurrentTheme } = useTheme()
  const [scrolled, setScrolled] = useState(false)
  const isLight = currentTheme === 'light'

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const toggleThemeMode = () => {
    if (currentTheme === 'light') {
      setCurrentTheme('oled')
    } else {
      setCurrentTheme('light')
    }
  }

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' })
    }
  }

  return (
    <motion.header
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 select-none ${
        scrolled
          ? isLight
            ? 'bg-white/85 backdrop-blur-md border-b border-neutral-200/80 shadow-sm py-3'
            : 'bg-black/80 backdrop-blur-md border-b border-neutral-800/80 shadow-2xl py-3'
          : 'bg-transparent py-5'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8 flex items-center justify-between">
        {/* Brand Lockup */}
        <div
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="flex items-center gap-3 cursor-pointer group"
        >
          <img
            src="/Bunkai-Chi-logo.png"
            alt="BunKai"
            className="w-6 h-6 object-contain filter transition-transform group-hover:scale-105"
          />
          <div className="flex items-center gap-2">
            <span
              className={`font-mono text-sm font-semibold tracking-wider uppercase ${
                isLight ? 'text-black' : 'text-white'
              }`}
            >
              BunKai
            </span>
            <span className="hidden sm:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded border border-neutral-500/30 text-neutral-400 uppercase tracking-widest">
              v2.0
            </span>
          </div>
        </div>

        {/* Desktop Navigation Links */}
        <nav className="hidden md:flex items-center gap-8 text-xs font-mono uppercase tracking-wider text-neutral-400">
          <button
            onClick={() => scrollToSection('philosophy')}
            className="hover:text-white transition-colors"
          >
            Philosophy
          </button>
          <button
            onClick={() => scrollToSection('dual-engine')}
            className="hover:text-white transition-colors"
          >
            Dual Engine
          </button>
          <button
            onClick={() => scrollToSection('reveals')}
            className="hover:text-white transition-colors"
          >
            Slices
          </button>
          <button
            onClick={() => scrollToSection('specs')}
            className="hover:text-white transition-colors"
          >
            Specs
          </button>
        </nav>

        {/* Right Actions: Theme Toggle & Library CTA */}
        <div className="flex items-center gap-3">
          {/* Theme switcher */}
          <button
            onClick={toggleThemeMode}
            className={`p-2 rounded-lg border text-xs font-mono transition-transform active:scale-[0.96] transition-colors flex items-center gap-1.5 ${
              isLight
                ? 'bg-neutral-100 hover:bg-neutral-200 border-neutral-300 text-neutral-800'
                : 'bg-neutral-900/80 hover:bg-neutral-800 border-neutral-800 text-neutral-300'
            }`}
            title={`Switch to ${isLight ? 'OLED True Black' : 'Paper Light'} Mode`}
            aria-label="Toggle Theme Mode"
          >
            {isLight ? (
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
              </svg>
            ) : (
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
            )}
            <span className="hidden sm:inline text-[10px] tracking-wider uppercase font-semibold">
              {currentTheme}
            </span>
          </button>

          {/* Primary Action Button */}
          <button
            onClick={onOpenLibrary}
            className={`px-4 py-2 rounded-lg text-xs font-mono font-medium tracking-wider uppercase transition-all duration-200 active:scale-[0.97] flex items-center gap-2 shadow-lg ${
              isLight
                ? 'bg-neutral-950 text-white hover:bg-neutral-800 shadow-neutral-950/10'
                : 'bg-white text-black hover:bg-neutral-200 shadow-white/10'
            }`}
          >
            <span>Open Library</span>
            <span className="text-[13px] leading-none">→</span>
          </button>
        </div>
      </div>
    </motion.header>
  )
}
