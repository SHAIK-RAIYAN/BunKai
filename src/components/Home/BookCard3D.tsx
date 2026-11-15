import { useState, useRef } from 'react'
import { motion } from 'motion/react'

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
  themeVariant?: 'oled' | 'charcoal' | 'paper'
}

export function BookCard3D({
  title,
  author,
  format,
  year = '1924',
  progress = 0,
  pagesOrChapters = '14 Chapters',
  accentLabel,
  onSelect,
  coverImage,
  themeVariant = 'oled',
}: BookCard3DProps) {
  const cardRef = useRef<HTMLDivElement>(null)
  const [rotateX, setRotateX] = useState(0)
  const [rotateY, setRotateY] = useState(0)
  const [isHovered, setIsHovered] = useState(false)

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return
    const rect = cardRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const centerX = rect.width / 2
    const centerY = rect.height / 2

    // Gentle 3D perspective tilt
    const rX = ((y - centerY) / centerY) * -10
    const rY = ((x - centerX) / centerX) * 12

    setRotateX(rX)
    setRotateY(rY)
  }

  const handleMouseLeave = () => {
    setIsHovered(false)
    setRotateX(0)
    setRotateY(0)
  }

  const bgStyles = {
    oled: 'bg-black text-white border-neutral-800',
    charcoal: 'bg-neutral-900 text-neutral-100 border-neutral-700/80',
    paper: 'bg-[#f6f5f0] text-neutral-900 border-[#e5e3d8]',
  }[themeVariant]

  return (
    <div
      className="perspective-[1000px] select-none"
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={handleMouseLeave}
    >
      <motion.div
        ref={cardRef}
        animate={{
          rotateX: isHovered ? rotateX : 0,
          rotateY: isHovered ? rotateY : 0,
          scale: isHovered ? 1.03 : 1,
          y: isHovered ? -4 : 0,
        }}
        transition={{
          type: 'spring',
          damping: 20,
          stiffness: 260,
          mass: 0.6,
        }}
        onClick={onSelect}
        className={`relative w-64 h-92 rounded-r-xl rounded-l-sm border shadow-2xl p-6 flex flex-col justify-between cursor-pointer transition-shadow duration-300 overflow-hidden ${bgStyles} ${
          isHovered ? 'shadow-[0_20px_50px_rgba(0,0,0,0.6)]' : 'shadow-lg'
        }`}
        style={{
          transformStyle: 'preserve-3d',
        }}
      >
        {/* Book Spine Texture Simulation (Left Edge) */}
        <div
          className="absolute left-0 top-0 bottom-0 w-4 pointer-events-none z-10"
          style={{
            background:
              'linear-gradient(90deg, rgba(0,0,0,0.45) 0%, rgba(255,255,255,0.08) 40%, rgba(0,0,0,0.2) 80%, transparent 100%)',
          }}
        />

        {/* Book Page Edges Shadow (Right Edge) */}
        <div
          className="absolute right-0 top-0 bottom-0 w-2 pointer-events-none z-10 opacity-40"
          style={{
            background:
              'repeating-linear-gradient(180deg, #111, #111 2px, #333 2px, #333 4px)',
          }}
        />

        {/* Optional Cover Image Background with Gradient Overlay */}
        {coverImage && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-30 mix-blend-luminosity">
            <img
              src={coverImage}
              alt=""
              className="w-full h-full object-cover scale-105 filter grayscale contrast-125"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/80 to-transparent" />
          </div>
        )}

        {/* Book Header / Meta */}
        <div className="relative z-10 flex items-center justify-between">
          <span className="text-[10px] font-mono tracking-widest font-semibold px-2 py-0.5 rounded border border-current/20 uppercase opacity-70">
            {format}
          </span>
          <span className="text-[10px] font-mono opacity-50 tabular-nums">{year}</span>
        </div>

        {/* Book Body: Title & Author */}
        <div className="relative z-10 my-auto pl-2 flex flex-col gap-2">
          {accentLabel && (
            <span className="text-[9px] font-mono uppercase tracking-widest text-neutral-400 opacity-80">
              {accentLabel}
            </span>
          )}
          <h4 className="text-xl font-serif font-bold tracking-tight leading-snug line-clamp-3">
            {title}
          </h4>
          <p className="text-xs font-mono opacity-70 tracking-wide uppercase">
            {author}
          </p>
        </div>

        {/* Book Footer: Reading Progress & Chapter stats */}
        <div className="relative z-10 pt-4 border-t border-current/15 flex flex-col gap-2">
          <div className="flex items-center justify-between text-[11px] font-mono opacity-70">
            <span>{pagesOrChapters}</span>
            <span className="tabular-nums font-semibold">{progress}% read</span>
          </div>

          {/* Minimal Progress Bar */}
          <div className="w-full h-1 bg-current/10 rounded-full overflow-hidden">
            <div
              className="h-full bg-current transition-all duration-500 rounded-full"
              style={{ width: `${Math.max(4, progress)}%` }}
            />
          </div>
        </div>

        {/* Realistic Lighting Sheen on Hover */}
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-300 z-20"
          style={{
            opacity: isHovered ? 0.15 : 0,
            background:
              'linear-gradient(135deg, rgba(255,255,255,0.4) 0%, transparent 60%)',
          }}
        />
      </motion.div>
    </div>
  )
}

