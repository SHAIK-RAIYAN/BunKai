export interface HomeFooterProps {
  onOpenLibrary: () => void
}

export function HomeFooter({ onOpenLibrary }: HomeFooterProps) {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <footer className="relative pt-24 pb-16 overflow-hidden select-none border-t border-neutral-800/80 bg-black">
      {/* Massive Monumental Typographic Sculpture in Background */}
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 pointer-events-none select-none z-0 w-full overflow-hidden flex justify-center opacity-[0.04]">
        <span className="text-[18vw] font-serif font-black tracking-tighter text-white leading-none whitespace-nowrap">
          BUNKAI
        </span>
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 md:px-8 flex flex-col justify-between min-h-[280px]">
        {/* Top Section: CTA Banner */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 pb-16 border-b border-neutral-900">
          <div className="max-w-xl">
            <h3 className="text-2xl sm:text-3xl font-serif text-white">
              Ready to start reading?
            </h3>
            <p className="mt-2 text-sm text-neutral-400 font-sans">
              No account creation. No tracking. Open BunKai and immerse into your books immediately.
            </p>
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={onOpenLibrary}
              className="px-6 py-3.5 rounded-xl text-xs font-mono font-semibold tracking-wider uppercase bg-white text-black hover:bg-neutral-200 transition-all duration-200 active:scale-[0.98] shadow-2xl flex items-center gap-2"
            >
              <span>Launch Library</span>
              <span className="text-sm">→</span>
            </button>

            <button
              onClick={scrollToTop}
              className="p-3.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 transition-all active:scale-[0.98]"
              title="Back to Top"
              aria-label="Back to top"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 10l7-7m0 0l7 7m-7-7v18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Bottom Section: Links & Metadata */}
        <div className="pt-10 flex flex-col sm:flex-row items-center justify-between gap-6 text-xs font-mono text-neutral-400">
          <div className="flex items-center gap-3">
            <img src="/Bunkai-Chi-logo.png" alt="BunKai" className="w-5 h-5 object-contain" />
            <span className="text-neutral-300 font-semibold tracking-wider uppercase">BunKai</span>
            <span className="text-neutral-500">•</span>
            <span>Private In-Browser Document Reader</span>
          </div>

          <div className="flex items-center gap-6">
            <a
              href="https://github.com/SHAIK-RAIYAN/BunKai"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white transition-colors"
            >
              GitHub
            </a>
            <button
              onClick={onOpenLibrary}
              className="hover:text-white transition-colors"
            >
              Library
            </button>
            <span className="text-neutral-400">MIT Open Source</span>
          </div>
        </div>
      </div>
    </footer>
  )
}

