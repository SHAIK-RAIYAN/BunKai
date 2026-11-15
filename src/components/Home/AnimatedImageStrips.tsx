import { useEffect, useRef, useMemo } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

export interface AnimatedImageStripsProps {
  src: string
  alt?: string
  stripCount?: number
  direction?: 'left-to-right' | 'right-to-left' | 'center-out' | 'fan'
  scaleFrom?: number
  scaleTo?: number
  scrub?: boolean | number
  startTrigger?: string
  endTrigger?: string
  className?: string
  imgClassName?: string
  aspectRatio?: string
  caption?: string
}

export function AnimatedImageStrips({
  src,
  alt = 'Document visual',
  stripCount = 20,
  direction = 'fan',
  scaleFrom = 1.35,
  scaleTo = 1.0,
  scrub = 1,
  startTrigger = 'top 85%',
  endTrigger = 'bottom 35%',
  className = '',
  imgClassName = '',
  aspectRatio = 'aspect-[16/10]',
  caption,
}: AnimatedImageStripsProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const stripsRef = useRef<(HTMLDivElement | null)[]>([])
  const imagesRef = useRef<(HTMLImageElement | null)[]>([])

  // Precompute strip geometries
  const stripsData = useMemo(() => {
    const data = []
    const widthPerStrip = 100 / stripCount

    for (let i = 0; i < stripCount; i++) {
      const left = i * widthPerStrip
      const right = (i + 1) * widthPerStrip
      // Slight 0.08% overlap to prevent subpixel hairline seams on high-DPI displays
      const finalLeft = i === 0 ? 0 : Number((left - 0.08).toFixed(3))
      const finalRight = i === stripCount - 1 ? 100 : Number((right + 0.08).toFixed(3))

      data.push({
        index: i,
        left,
        right,
        finalLeft,
        finalRight,
      })
    }
    return data
  }, [stripCount])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    // Check for reduced motion preference
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReducedMotion) {
      // Show fully revealed immediately
      stripsRef.current.forEach((strip, i) => {
        if (!strip) return
        const d = stripsData[i]
        strip.style.clipPath = `polygon(${d.finalLeft}% 0%, ${d.finalRight}% 0%, ${d.finalRight}% 100%, ${d.finalLeft}% 100%)`
      })
      imagesRef.current.forEach((img) => {
        if (!img) return
        img.style.transform = `scale(${scaleTo})`
      })
      return
    }

    const ctx = gsap.context(() => {
      const validStrips = stripsRef.current.filter(Boolean) as HTMLDivElement[]
      const validImages = imagesRef.current.filter(Boolean) as HTMLImageElement[]

      // Master scroll-triggered timeline
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: container,
          start: startTrigger,
          end: endTrigger,
          scrub: scrub,
        },
      })

      // Calculate initial clip paths based on direction
      validStrips.forEach((strip, i) => {
        const d = stripsData[i]
        let initialClip = ''

        if (direction === 'fan') {
          // Venetian blind blade angle: top edge starts at left, bottom edge starts even further left
          initialClip = `polygon(${d.left}% 0%, ${d.left}% 0%, ${d.left}% 100%, ${d.left}% 100%)`
        } else if (direction === 'center-out') {
          const mid = (d.left + d.right) / 2
          initialClip = `polygon(${mid}% 0%, ${mid}% 0%, ${mid}% 100%, ${mid}% 100%)`
        } else if (direction === 'right-to-left') {
          initialClip = `polygon(${d.right}% 0%, ${d.right}% 0%, ${d.right}% 100%, ${d.right}% 100%)`
        } else {
          // left-to-right
          initialClip = `polygon(${d.left}% 0%, ${d.left}% 0%, ${d.left}% 100%, ${d.left}% 100%)`
        }

        gsap.set(strip, { clipPath: initialClip })
      })

      // Stagger settings
      const staggerConfig: gsap.StaggerVars = {
        each: 0.02,
        from:
          direction === 'right-to-left'
            ? 'end'
            : direction === 'center-out'
              ? 'center'
              : 'start',
      }

      // 1. Reveal strip clip paths with Venetian blind opening
      tl.to(
        validStrips,
        {
          clipPath: (i: number) => {
            const d = stripsData[i]
            return `polygon(${d.finalLeft}% 0%, ${d.finalRight}% 0%, ${d.finalRight}% 100%, ${d.finalLeft}% 100%)`
          },
          stagger: staggerConfig,
          ease: 'power2.inOut',
          duration: 1,
        },
        0
      )

      // 2. Zoom out photo from scaleFrom to scaleTo (smooth depth settle)
      tl.fromTo(
        validImages,
        {
          scale: scaleFrom,
          filter: 'contrast(1.05)',
        },
        {
          scale: scaleTo,
          filter: 'contrast(1)',
          ease: 'power2.out',
          duration: 1.2,
        },
        0
      )
    }, container)

    return () => {
      ctx.revert()
    }
  }, [stripsData, direction, scaleFrom, scaleTo, scrub, startTrigger, endTrigger])

  return (
    <div className={`relative flex flex-col group select-none ${className}`}>
      {/* Sliced Image Viewport Container */}
      <div
        ref={containerRef}
        className={`relative w-full overflow-hidden rounded-xl bg-neutral-900 border border-neutral-800/80 shadow-2xl transition-all duration-300 ${aspectRatio}`}
      >
        {/* Subtle monochrome ambient backdrop */}
        <div className="absolute inset-0 bg-neutral-950/60 pointer-events-none z-0" />

        {/* Dynamic Vertical Strips */}
        {stripsData.map((strip, i) => (
          <div
            key={strip.index}
            ref={(el) => {
              stripsRef.current[i] = el
            }}
            className="absolute inset-0 w-full h-full will-change-[clip-path]"
            style={{
              zIndex: stripCount - Math.abs(Math.floor(stripCount / 2) - i),
            }}
          >
            <img
              ref={(el) => {
                imagesRef.current[i] = el
              }}
              src={src}
              alt={i === 0 ? alt : ''}
              loading="lazy"
              className={`absolute inset-0 w-full h-full object-cover will-change-transform grayscale transition-all duration-500 group-hover:grayscale-[0.6] ${imgClassName}`}
              style={{
                transformOrigin: '50% 50%',
              }}
            />
            {/* Subtle Venetian blade edge shadow for depth */}
            <div
              className="absolute inset-0 pointer-events-none opacity-20 mix-blend-overlay"
              style={{
                background:
                  'linear-gradient(90deg, rgba(0,0,0,0.5) 0%, rgba(255,255,255,0.05) 50%, rgba(0,0,0,0.5) 100%)',
              }}
            />
          </div>
        ))}

        {/* Framing edge vignette */}
        <div className="absolute inset-0 pointer-events-none rounded-xl ring-1 ring-inset ring-white/10" />
      </div>

      {/* Optional Editorial Technical Annotation */}
      {caption && (
        <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono tracking-wider text-neutral-500 uppercase">
          <span>{caption}</span>
          <span className="opacity-60 tabular-nums">[{stripCount} SLICES • SCRUB]</span>
        </div>
      )}
    </div>
  )
}

