import { useEffect, useRef, useState, useMemo } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

export interface AnimatedImageStripsProps {
  src: string
  alt?: string
  stripCount?: number
  scaleFrom?: number
  scaleTo?: number
  scrub?: boolean | number
  direction?: string
  startTrigger?: string
  endTrigger?: string
  className?: string
  imgClassName?: string
  aspectRatio?: string
  objectFit?: 'cover' | 'contain'
  priority?: boolean
  caption?: string
}

export function AnimatedImageStrips({
  src,
  alt = 'Editorial artwork',
  stripCount: customStripCount,
  scaleFrom = 1.12,
  scaleTo = 1.0,
  scrub = 0.35,
  direction: _direction = 'fan',
  startTrigger = 'top 85%',
  endTrigger = 'center 60%',
  className = '',
  imgClassName = '',
  aspectRatio = 'aspect-[16/9]',
  objectFit = 'cover',
  priority = false,
  caption,
}: AnimatedImageStripsProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const stripsRef = useRef<(HTMLDivElement | null)[]>([])
  const imagesRef = useRef<(HTMLImageElement | null)[]>([])

  // Dynamic responsive strip count: lighter on mobile for fluid 120fps scrub
  const [stripCount, setStripCount] = useState(() => {
    if (customStripCount) return customStripCount
    if (typeof window !== 'undefined' && window.innerWidth < 640) return 10
    if (typeof window !== 'undefined' && window.innerWidth < 1024) return 14
    return 18
  })

  useEffect(() => {
    if (customStripCount) return
    const updateCount = () => {
      const w = window.innerWidth
      if (w < 640) setStripCount(10)
      else if (w < 1024) setStripCount(14)
      else setStripCount(18)
    }
    window.addEventListener('resize', updateCount, { passive: true })
    return () => window.removeEventListener('resize', updateCount)
  }, [customStripCount])

  // Precompute strip geometries
  const stripsData = useMemo(() => {
    const data = []
    const widthPerStrip = 100 / stripCount

    for (let i = 0; i < stripCount; i++) {
      const left = i * widthPerStrip
      const right = (i + 1) * widthPerStrip
      // Micro subpixel overlap (0.06%) prevents hairline rendering seams
      const finalLeft = i === 0 ? 0 : Number((left - 0.06).toFixed(3))
      const finalRight = i === stripCount - 1 ? 100 : Number((right + 0.06).toFixed(3))

      data.push({
        index: i,
        left,
        right,
        width: widthPerStrip,
        finalLeft,
        finalRight,
      })
    }
    return data
  }, [stripCount])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    // Reduced motion preference: reveal immediately without motion
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReducedMotion) {
      stripsRef.current.forEach((strip, i) => {
        if (!strip || !stripsData[i]) return
        const d = stripsData[i]
        strip.style.clipPath = `polygon(${d.finalLeft}% 0%, ${d.finalRight}% 0%, ${d.finalRight}% 100%, ${d.finalLeft}% 100%)`
        strip.style.transform = 'none'
      })
      imagesRef.current.forEach((img) => {
        if (img) img.style.transform = `scale(${scaleTo})`
      })
      return
    }

    const ctx = gsap.context(() => {
      const validStrips = stripsRef.current.filter(Boolean) as HTMLDivElement[]
      const validImages = imagesRef.current.filter(Boolean) as HTMLImageElement[]

      if (validStrips.length === 0) return

      // Master Scroll-Triggered Timeline
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: container,
          start: startTrigger,
          end: endTrigger,
          scrub: scrub,
        },
      })

      // Set initial state:
      // True Venetian blind fanning angle — top corner opens before bottom corner
      validStrips.forEach((strip, i) => {
        const d = stripsData[i]
        if (!d) return

        const fanOffset = d.width * 0.12
        const initialClip = `polygon(${d.left + fanOffset}% 0%, ${d.left + fanOffset}% 0%, ${d.left - fanOffset}% 100%, ${d.left - fanOffset}% 100%)`
        const waveY = (i % 2 === 0 ? 1 : -1) * 6

        gsap.set(strip, {
          clipPath: initialClip,
          y: waveY,
          opacity: 0.9,
        })
      })

      // 1. Coordinated fanning unveil across vertical segments
      tl.to(
        validStrips,
        {
          clipPath: (i: number) => {
            const d = stripsData[i]
            if (!d) return 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)'
            return `polygon(${d.finalLeft}% 0%, ${d.finalRight}% 0%, ${d.finalRight}% 100%, ${d.finalLeft}% 100%)`
          },
          y: 0,
          opacity: 1,
          stagger: {
            each: 0.008,
            from: 'start',
          },
          ease: 'power2.out',
          duration: 0.6,
        },
        0
      )

      // 2. Smooth unified zoom-out settling into natural uncropped composition
      tl.fromTo(
        validImages,
        {
          scale: scaleFrom,
        },
        {
          scale: scaleTo,
          ease: 'power2.out',
          duration: 0.65,
        },
        0
      )
    }, container)

    return () => {
      ctx.revert()
    }
  }, [stripsData, scaleFrom, scaleTo, scrub, startTrigger, endTrigger])

  return (
    <div className={`relative flex w-full flex-col select-none ${className}`}>
      <div
        ref={containerRef}
        className={`relative w-full overflow-hidden ${aspectRatio}`}
      >
        {stripsData.map((strip, i) => (
          <div
            key={strip.index}
            ref={(el) => {
              stripsRef.current[i] = el
            }}
            className="absolute inset-0 h-full w-full will-change-[clip-path]"
            style={{ zIndex: stripCount - i }}
          >
            {/* Image strip */}
            <img
              ref={(el) => {
                imagesRef.current[i] = el
              }}
              src={src}
              alt={i === 0 ? alt : ''}
              loading={priority ? 'eager' : 'lazy'}
              decoding="async"
              fetchPriority={priority ? 'high' : 'auto'}
              className={`absolute inset-0 h-full w-full will-change-transform ${imgClassName}`}
              style={{
                objectFit,
                objectPosition: 'center',
                transformOrigin: '50% 50%',
              }}
            />
          </div>
        ))}
      </div>
      {caption && (
        <div className="mt-3 text-[10px] text-[var(--text-muted)]">
          {caption}
        </div>
      )}
    </div>
  )
}
