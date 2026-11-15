import { useRef, type ChangeEvent } from 'react'
import { motion } from 'motion/react'
import { AnimatedImageStrips } from './AnimatedImageStrips'
import { CurvedArrow } from './CurvedArrow'

export interface HeroSectionProps {
  onOpenLibrary: () => void
  onImportDocument?: (file: File) => void
}

export function HeroSection({
  onOpenLibrary,
  onImportDocument,
}: HeroSectionProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    if (file) {
      onImportDocument?.(file)
      event.currentTarget.value = ''
    }
  }

  return (
    <section className="relative w-full">
      <div className="mx-auto w-full max-w-6xl px-4 pt-32 pb-16 sm:px-6 md:pt-40 md:pb-24 lg:px-8">
        {/* Introduction */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-4xl"
        >
          <span className="mb-6 block text-[10px] font-mono uppercase tracking-[0.22em] text-[var(--text-muted)] sm:text-xs">
            A quieter way to read
          </span>
          <h1 className="max-w-4xl font-serif text-[clamp(3.25rem,8vw,7rem)] font-normal leading-[0.98] tracking-[-0.055em] text-[var(--text-primary)]">
            Read without <br />
            <span className="italic font-light">noise.</span>
          </h1>
          <p className="mt-7 max-w-2xl text-base leading-[1.8] text-[var(--text-muted)] sm:text-lg">
            A focused reading space for EPUB books and PDFs. Your library stays in your browser,
            while the interface gets out of the way and lets you stay with the story.
          </p>
        </motion.div>

        {/* Primary actions */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.6,
            delay: 0.2,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="mt-9 flex flex-wrap items-center gap-3"
        >
          <button
            type="button"
            onClick={onOpenLibrary}
            className="inline-flex min-h-12 items-center gap-3 bg-[var(--cta-bg)] px-6 py-3 text-xs font-mono font-semibold uppercase tracking-wider text-[var(--cta-text)] transition-opacity hover:opacity-85 active:scale-[0.98]"
          >
            Open library <span aria-hidden="true">↗</span>
          </button>
          {onImportDocument && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".epub,.pdf,application/pdf,application/epub+zip"
                className="hidden"
                onChange={handleFileChange}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-12 items-center gap-3 border border-[var(--border-color)] px-6 py-3 text-xs font-mono uppercase tracking-wider text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-card)] active:scale-[0.98]"
              >
                <span>Import a book</span>
                <span aria-hidden="true">↓</span>
              </button>
            </>
          )}
        </motion.div>

        {/* Main cinematic image */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.9,
            delay: 0.3,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="mt-16 sm:mt-20 md:mt-24"
        >
          <AnimatedImageStrips
            src="/images/golden-ratio-fresco.jpg"
            alt="A quiet reading moment beneath a starry night sky"
            aspectRatio="aspect-[16/9]"
            stripCount={16}
            direction="fan"
            scaleFrom={1.12}
            scaleTo={1}
            scrub={0.35}
            startTrigger="top 85%"
            endTrigger="center 60%"
            priority
            className="w-full"
          />
        </motion.div>

        {/* One restrained editorial annotation */}
        <div className="mt-4 flex justify-end">
          <CurvedArrow
            label="A little more room to get lost in a book."
            direction="up-left"
            className="text-[var(--text-muted)]"
          />
        </div>
      </div>
    </section>
  )
}
