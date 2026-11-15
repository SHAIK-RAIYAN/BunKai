import {
  useMotionValue,
  useSpring,
  useReducedMotion,
  motion,
} from 'motion/react'
import type {
  PointerEvent as ReactPointerEvent,
  KeyboardEvent,
} from 'react'

export interface BookCard3DProps {
  title: string
  author: string
  format: 'EPUB' | 'PDF'
  year?: string
  progress?: number
  pagesOrChapters?: string
  accentLabel?: string
  onSelect?: () => void
  coverImage?: string
  /** Retained for compatibility. Theme is now controlled globally. */
  themeVariant?: 'oled' | 'charcoal' | 'paper'
}

export function BookCard3D({
  title,
  author,
  format,
  year,
  progress,
  pagesOrChapters,
  accentLabel,
  onSelect,
  coverImage,
}: BookCard3DProps) {
  const prefersReducedMotion = useReducedMotion()

  const rawRotateX = useMotionValue(0)
  const rawRotateY = useMotionValue(0)

  const rotateX = useSpring(rawRotateX, {
    stiffness: 180,
    damping: 22,
    mass: 0.5,
  })
  const rotateY = useSpring(rawRotateY, {
    stiffness: 180,
    damping: 22,
    mass: 0.5,
  })

  const handlePointerMove = (
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    if (event.pointerType !== 'mouse' || prefersReducedMotion) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width - 0.5
    const y = (event.clientY - bounds.top) / bounds.height - 0.5
    rawRotateX.set(-y * 6)
    rawRotateY.set(x * 8)
  }

  const resetTilt = () => {
    rawRotateX.set(0)
    rawRotateY.set(0)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!onSelect) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect()
    }
  }

  return (
    <div
      className="w-full [perspective:1000px]"
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
    >
      <motion.div
        role={onSelect ? 'button' : undefined}
        tabIndex={onSelect ? 0 : undefined}
        aria-label={onSelect ? `Open ${title}` : undefined}
        onClick={onSelect}
        onKeyDown={handleKeyDown}
        whileHover={
          prefersReducedMotion ? undefined : { y: -4, scale: 1.015 }
        }
        transition={{
          type: 'spring',
          stiffness: 240,
          damping: 24,
        }}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        className={`
          relative isolate aspect-[5/7] w-full overflow-hidden border border-[var(--border-color)] bg-[var(--surface-card)] p-4 sm:p-5 text-[var(--text-primary)]
          ${onSelect ? 'cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--text-primary)]' : ''}
        `}
      >
        {/* Subtle cover artwork with gently visible colors */}
        {coverImage && (
          <div className="absolute inset-0 -z-10 overflow-hidden">
            <img
              src={coverImage}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover saturate-[0.5] contrast-110 opacity-[0.32] transition-opacity duration-300"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, var(--surface-card) 0%, transparent 42%, var(--surface-card) 100%)',
                opacity: 0.85,
              }}
            />
          </div>
        )}

        {/* Spine detail */}
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 top-0 w-[3px]"
          style={{
            background:
              'linear-gradient(180deg, transparent, var(--text-muted), transparent)',
            opacity: 0.45,
          }}
        />

        {/* Book information */}
        <div className="relative flex h-full flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[9px] font-mono uppercase tracking-[0.16em] text-[var(--text-muted)]">
              {format}
            </span>
            {year && (
              <span className="text-[9px] font-mono text-[var(--text-faint)]">
                {year}
              </span>
            )}
          </div>

          <div className="min-w-0">
            {accentLabel && (
              <span className="mb-2 block text-[9px] font-mono uppercase tracking-widest text-[var(--text-muted)]">
                {accentLabel}
              </span>
            )}
            <h3 className="line-clamp-3 font-serif text-lg leading-tight tracking-tight text-[var(--text-primary)] sm:text-xl">
              {title}
            </h3>
            <p className="mt-3 text-[10px] leading-relaxed text-[var(--text-muted)]">
              {author}
            </p>
          </div>

          <div className="border-t border-[var(--border-color)] pt-3">
            {pagesOrChapters && (
              <p className="mb-2 text-[9px] text-[var(--text-muted)]">
                {pagesOrChapters}
              </p>
            )}
            {typeof progress === 'number' && progress > 0 && (
              <>
                <div className="mb-2 flex items-center justify-between text-[9px] font-mono text-[var(--text-muted)]">
                  <span>Reading progress</span>
                  <span>{Math.min(100, Math.max(0, progress))}%</span>
                </div>
                <div className="h-px w-full bg-[var(--border-color)]">
                  <div
                    className="h-full bg-[var(--text-primary)]"
                    style={{
                      width: `${Math.min(100, Math.max(0, progress))}%`,
                    }}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  )
}
