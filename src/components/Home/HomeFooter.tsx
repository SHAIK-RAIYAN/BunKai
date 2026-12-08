
export interface HomeFooterProps {
  onOpenLibrary: () => void
}

export function HomeFooter({ onOpenLibrary }: HomeFooterProps) {
  const scrollToTop = () => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches

    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'instant' : 'smooth',
    })
  }

  const year = new Date().getFullYear()

  return (
    <footer
      className="
        relative isolate w-full overflow-hidden
        border-t border-[var(--border-color)]
      "
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">

        {/* Main invitation */}
        <div
          className="
            grid grid-cols-1 items-end gap-9
            border-b border-[var(--border-color)]
            py-16 sm:py-20
            md:grid-cols-[1fr_auto]
            md:gap-12 md:py-24
          "
        >
          <div className="max-w-2xl">
            <span
              className="
                mb-5 block
                font-mono text-[10px] uppercase
                tracking-[0.22em]
                text-[var(--text-muted)]
                sm:text-xs
              "
            >
              Whenever you're ready
            </span>

            <h2
              className="
                max-w-xl font-serif font-normal
                text-3xl leading-[1.12] tracking-tight
                text-[var(--text-primary)]
                sm:text-4xl md:text-5xl
              "
            >
              Your next chapter
              <br />
              <span className="italic">is waiting.</span>
            </h2>

            <p
              className="
                mt-5 max-w-md
                text-sm leading-[1.85]
                text-[var(--text-muted)]
                sm:text-base
              "
            >
              Return to your library and settle into your
              next read. No distractions. Just you and your books.
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-3 md:pb-1">
            <button
              type="button"
              onClick={onOpenLibrary}
              className="
                inline-flex min-h-12 items-center gap-3
                px-6 py-3
                bg-[var(--cta-bg)]
                text-[var(--cta-text)]
                font-mono text-[11px] font-semibold
                uppercase tracking-[0.12em]
                transition-opacity duration-200
                hover:opacity-80
                active:scale-[0.98]
                focus-visible:outline
                focus-visible:outline-2
                focus-visible:outline-offset-4
                focus-visible:outline-[var(--text-primary)]
              "
            >
              Open library
              <span aria-hidden="true">↗</span>
            </button>

            <button
              type="button"
              onClick={scrollToTop}
              className="
                inline-flex min-h-12 items-center gap-2
                border border-[var(--border-color)]
                px-5 py-3
                font-mono text-[11px]
                uppercase tracking-[0.12em]
                text-[var(--text-primary)]
                transition-colors duration-200
                hover:bg-[var(--surface-card)]
                active:scale-[0.98]
                focus-visible:outline
                focus-visible:outline-2
                focus-visible:outline-offset-4
                focus-visible:outline-[var(--text-primary)]
              "
            >
              <span aria-hidden="true">↑</span>
              Back to top
            </button>
          </div>
        </div>

        {/* Brand signature */}
        <div
          className="
            flex flex-col gap-4
            border-b border-[var(--border-color)]
            py-7
            sm:flex-row sm:items-center sm:justify-between
          "
        >
          <div className="flex items-center gap-3">
            <img
              src="/Bunkai-Chi-logo.png"
              alt=""
              aria-hidden="true"
              width={22}
              height={22}
              className="h-[22px] w-[22px] object-contain opacity-80"
            />

            <span
              className="
                font-mono text-[11px] font-semibold
                uppercase tracking-[0.2em]
                text-[var(--text-primary)]
              "
            >
              BunKai
            </span>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]"
          >
            <a href="/epub-reader-online" className="transition-colors hover:text-[var(--text-primary)]">
              EPUB Reader
            </a>
            <a href="/pdf-reader-online" className="transition-colors hover:text-[var(--text-primary)]">
              PDF Reader
            </a>
            <a href="/dark-pdf-reader" className="transition-colors hover:text-[var(--text-primary)]">
              Dark PDF
            </a>
            <a href="/guides/how-to-open-epub-files" className="transition-colors hover:text-[var(--text-primary)]">
              Guides
            </a>
            <a href="/about" className="transition-colors hover:text-[var(--text-primary)]">
              About
            </a>
            <a href="/privacy" className="transition-colors hover:text-[var(--text-primary)]">
              Privacy
            </a>
          </nav>

          <span
            className="
              font-mono text-[10px]
              tracking-wider
              text-[var(--text-faint)]
            "
          >
            © {year} BunKai
          </span>
        </div>

        {/* Monumental typographic signature */}
        <div
          aria-hidden="true"
          className="
            relative flex h-[clamp(105px,17vw,220px)]
            w-full items-end justify-center
            overflow-hidden select-none
          "
        >
          {/* Soft background ghost */}
          <span
            className="
              absolute bottom-[-10%] left-1/2
              -translate-x-1/2
              whitespace-nowrap
              font-serif font-black
              leading-[0.8] tracking-[-0.09em]
              text-[var(--text-primary)]
              blur-[12px]
            "
            style={{
              fontSize: 'clamp(80px, 18vw, 230px)',
              opacity: 0.055,
            }}
          >
            BUNKAI
          </span>

          {/* Main sculpted lettering */}
          <span
            className="
              relative whitespace-nowrap
              font-serif font-black
              leading-[0.8] tracking-[-0.09em]
              text-[var(--text-primary)]
            "
            style={{
              fontSize: 'clamp(80px, 18vw, 230px)',
              opacity: 0.075,
            }}
          >
            BUNKAI
          </span>

          {/* Fine outline detail */}
          <span
            className="
              pointer-events-none absolute bottom-[-10%] left-1/2
              -translate-x-1/2
              whitespace-nowrap
              font-serif font-black
              leading-[0.8] tracking-[-0.09em]
              text-transparent
            "
            style={{
              fontSize: 'clamp(80px, 18vw, 230px)',
              WebkitTextStroke: '1px var(--text-muted)',
              opacity: 0.18,
            }}
          >
            BUNKAI
          </span>
        </div>
      </div>
    </footer>
  )
}
