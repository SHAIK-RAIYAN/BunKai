import { useRef } from 'react'
import { motion } from 'motion/react'
import { AnimatedImageStrips } from './AnimatedImageStrips'
import { CurvedArrow } from './CurvedArrow'

export interface HeroSectionProps {
  onOpenLibrary: () => void
  onImportDocument?: (file: File) => void
}

export function HeroSection({ onOpenLibrary, onImportDocument }: HeroSectionProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file && onImportDocument) {
      onImportDocument(file)
    }
  }

  return (
    <section className="relative min-h-screen pt-32 pb-24 md:pt-40 md:pb-32 px-4 sm:px-6 md:px-8 max-w-7xl mx-auto flex flex-col justify-center select-none">
      {/* Hidden File Input for Direct Import Action */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".epub,.pdf"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Top Overline Pill & System Status */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="flex items-center gap-3 mb-6"
      >
        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-mono tracking-widest uppercase bg-neutral-900 border border-neutral-800 text-neutral-300 shadow-sm">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          BunKai 2.0 Engine Live
        </span>
        <span className="text-xs font-mono text-neutral-400 hidden sm:inline">
          Local-First • Zero Cloud Telemetry • In-Browser Dual Engine
        </span>
      </motion.div>

      {/* Hero Headline */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.2, ease: [0.23, 1, 0.32, 1] }}
        className="max-w-4xl"
      >
        <h1 className="text-4xl sm:text-6xl md:text-7xl lg:text-8xl font-serif font-normal tracking-tight text-white leading-[1.05] text-balance">
          Words in their <br />
          <span className="italic font-light text-neutral-400">purest state.</span>
        </h1>
        <p className="mt-6 text-base sm:text-lg md:text-xl text-neutral-400 font-sans max-w-2xl leading-relaxed text-pretty">
          A high-performance document sanctuary engineered for EPUB and PDF.
          Native OLED true-black, virtualized continuous vertical flow,
          and zero cloud dependencies. Your books never leave your hardware.
        </p>
      </motion.div>

      {/* Action CTA Buttons */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.35, ease: [0.23, 1, 0.32, 1] }}
        className="mt-8 flex flex-wrap items-center gap-4"
      >
        <button
          onClick={onOpenLibrary}
          className="px-6 py-3.5 rounded-xl text-sm font-mono font-semibold tracking-wider uppercase bg-white text-black hover:bg-neutral-200 transition-all duration-200 active:scale-[0.98] shadow-xl flex items-center gap-2.5"
        >
          <span>Open Library</span>
          <span className="text-base leading-none">→</span>
        </button>

        <button
          onClick={() => fileInputRef.current?.click()}
          className="px-6 py-3.5 rounded-xl text-sm font-mono tracking-wider uppercase bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 transition-all duration-200 active:scale-[0.98] flex items-center gap-2.5"
        >
          <svg className="w-4 h-4 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
          </svg>
          <span>Import EPUB / PDF</span>
        </button>

        <div className="flex items-center gap-6 ml-auto text-xs font-mono text-neutral-400 pt-2 sm:pt-0">
          <div className="flex flex-col">
            <span className="text-white font-semibold tabular-nums">0.00ms</span>
            <span className="text-[10px] uppercase">Cloud Latency</span>
          </div>
          <div className="w-px h-6 bg-neutral-800" />
          <div className="flex flex-col">
            <span className="text-white font-semibold tabular-nums">120 FPS</span>
            <span className="text-[10px] uppercase">Scroll Flow</span>
          </div>
        </div>
      </motion.div>

      {/* Featured Strip-Reveal Hero Visual (Classical Fresco - Golden Ratio & Architecture) */}
      <div className="relative mt-16 md:mt-24 w-full">
        {/* Curved Arrow Annotation */}
        <div className="absolute -top-12 sm:-top-16 right-4 sm:right-12 z-30">
          <CurvedArrow
            badge="Golden Ratio Engine"
            label="Proportional geometry & optical rhythm"
            sublabel="Calculated relative to browser viewport"
            direction="down-left"
          />
        </div>

        {/* 20-Strip Scroll-Driven Venetian Blinds Reveal Component */}
        <AnimatedImageStrips
          src="/images/golden-ratio-fresco.jpg"
          alt="Classical architectural fresco depicting golden ratio circles, arcs and the scholar at work"
          stripCount={20}
          direction="fan"
          scaleFrom={1.35}
          scaleTo={1.0}
          scrub={1.2}
          aspectRatio="aspect-[16/10] sm:aspect-[16/9]"
          caption="Fig. 01 — Architectural Geometry & Golden Ratio Typography In BunKai"
          className="w-full"
        />
      </div>
    </section>
  )
}

