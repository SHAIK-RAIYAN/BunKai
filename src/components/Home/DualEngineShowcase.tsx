import { motion } from 'motion/react'
import { CurvedArrow } from './CurvedArrow'

export function DualEngineShowcase() {
  return (
    <section id="dual-engine" className="py-24 md:py-36 px-4 sm:px-6 md:px-8 max-w-7xl mx-auto select-none">
      {/* Section Header */}
      <div className="flex flex-col gap-3 max-w-3xl mb-16">
        <span className="text-xs font-mono uppercase tracking-widest text-neutral-400">
          Two Formats • Two First-Class Engines
        </span>
        <h2 className="text-3xl sm:text-5xl md:text-6xl font-serif font-normal text-white tracking-tight">
          Engineered without compromises.
        </h2>
        <p className="text-base sm:text-lg text-neutral-400 font-sans leading-relaxed">
          Most web readers treat PDFs as second-class scans or force EPUBs into rigid faux-paper rectangles.
          BunKai implements two dedicated, high-performance rendering pipelines built from the ground up.
        </p>
      </div>

      {/* Dual Engine Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 relative">
        {/* Left Card: EPUB Continuous Vertical Stream */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-60px' }}
          transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
          className="relative rounded-2xl bg-neutral-900/60 border border-neutral-800 p-8 flex flex-col justify-between overflow-hidden group hover:border-neutral-700 transition-colors"
        >
          {/* Subtle background glow */}
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/[0.02] rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10">
            {/* Header / Engine Tag */}
            <div className="flex items-center justify-between mb-6">
              <span className="px-2.5 py-1 rounded text-xs font-mono uppercase tracking-wider font-bold bg-neutral-800 text-white border border-neutral-700">
                Engine I: EPUB
              </span>
              <span className="text-xs font-mono text-neutral-400">Continuous Stream</span>
            </div>

            <h3 className="text-2xl font-serif text-white mb-3">
              Infinite Vertical Flow
            </h3>
            <p className="text-sm text-neutral-400 leading-relaxed mb-6">
              Chapters stitch together in a seamless vertical continuum.
              No jarring page-turn interruptions, no reflow latency.
              Navigate effortlessly using intra-chapter CFI coordinate bookmarks.
            </p>

            {/* Interactive Feature Grid */}
            <div className="grid grid-cols-2 gap-3 mb-8 text-xs font-mono">
              <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800/80">
                <span className="text-neutral-400 block mb-1">AUTO-SCROLL</span>
                <span className="text-white font-semibold">5px/s — 120px/s</span>
              </div>
              <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800/80">
                <span className="text-neutral-400 block mb-1">BOOKMARKING</span>
                <span className="text-white font-semibold">Exact CFI Hash</span>
              </div>
              <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800/80">
                <span className="text-neutral-400 block mb-1">TYPOGRAPHY</span>
                <span className="text-white font-semibold">Dynamic Kerning</span>
              </div>
              <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800/80">
                <span className="text-neutral-400 block mb-1">OFFLINE</span>
                <span className="text-white font-semibold">Instant Cache</span>
              </div>
            </div>
          </div>

          {/* Interactive EPUB Preview Snippet */}
          <div className="relative rounded-xl bg-black border border-neutral-800 p-5 font-serif text-neutral-300 text-sm leading-relaxed shadow-inner">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-neutral-800 text-[10px] font-mono uppercase tracking-widest text-neutral-400">
              <span>Chapter IV • The Open Road</span>
              <span className="tabular-nums">64% Progress</span>
            </div>
            <p className="opacity-90 italic">
              "The morning wind forever blows, the poem of creation is uninterrupted;
              but few are the ears that hear it. Olympus is but the outside of the earth everywhere."
            </p>
            <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-neutral-400">
              <span>Henry David Thoreau • Walden</span>
              <span className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800">CFI: epubcfi(/6/12)</span>
            </div>
          </div>
        </motion.div>

        {/* Right Card: PDF High-Fidelity Canvas */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-60px' }}
          transition={{ duration: 0.6, delay: 0.15, ease: [0.23, 1, 0.32, 1] }}
          className="relative rounded-2xl bg-neutral-900/60 border border-neutral-800 p-8 flex flex-col justify-between overflow-hidden group hover:border-neutral-700 transition-colors"
        >
          {/* Subtle background glow */}
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/[0.02] rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10">
            {/* Header / Engine Tag */}
            <div className="flex items-center justify-between mb-6">
              <span className="px-2.5 py-1 rounded text-xs font-mono uppercase tracking-wider font-bold bg-neutral-800 text-white border border-neutral-700">
                Engine II: PDF
              </span>
              <span className="text-xs font-mono text-neutral-400">Virtualized Canvas</span>
            </div>

            <h3 className="text-2xl font-serif text-white mb-3">
              Image-Preserving OLED Dark
            </h3>
            <p className="text-sm text-neutral-400 leading-relaxed mb-6">
              Read 2,000-page dense technical manuals without memory exhaustion.
              Our TanStack virtualizer mounts only visible viewports, while our custom color shader
              converts blinding white pages to pure OLED black without corrupting diagrams.
            </p>

            {/* Interactive Feature Grid */}
            <div className="grid grid-cols-2 gap-3 mb-8 text-xs font-mono">
              <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800/80">
                <span className="text-neutral-400 block mb-1">VIRTUALIZATION</span>
                <span className="text-white font-semibold">TanStack Virtual</span>
              </div>
              <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800/80">
                <span className="text-neutral-400 block mb-1">OLED INVERSION</span>
                <span className="text-white font-semibold">Non-destructive</span>
              </div>
              <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800/80">
                <span className="text-neutral-400 block mb-1">TEXT LAYER</span>
                <span className="text-white font-semibold">Subpixel Native</span>
              </div>
              <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800/80">
                <span className="text-neutral-400 block mb-1">MEMORY POOL</span>
                <span className="text-white font-semibold">&lt; 85MB Fixed</span>
              </div>
            </div>
          </div>

          {/* Interactive PDF Page Simulation with Inverted Dark Mode */}
          <div className="relative rounded-xl bg-black border border-neutral-800 p-5 text-neutral-300 shadow-inner">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-neutral-800 text-[10px] font-mono uppercase tracking-widest text-neutral-400">
              <span>Document Page 142 / 850</span>
              <span className="text-emerald-400">OLED Dark Active</span>
            </div>
            <div className="flex items-center gap-4">
              <div className="w-16 h-20 rounded bg-neutral-800 border border-neutral-700 flex flex-col items-center justify-center text-[10px] font-mono text-neutral-400">
                <span className="text-white font-bold">FIG. 4</span>
                <span className="text-[8px]">DIAGRAM</span>
              </div>
              <div className="flex-1 flex flex-col gap-1.5 font-mono text-xs">
                <div className="h-2 bg-neutral-700 rounded w-full" />
                <div className="h-2 bg-neutral-800 rounded w-5/6" />
                <div className="h-2 bg-neutral-700 rounded w-4/6" />
                <div className="h-2 bg-neutral-800 rounded w-full" />
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Curved Arrow Annotation */}
      <div className="mt-8 flex justify-end">
        <CurvedArrow
          badge="Zero Memory Leak"
          label="Off-screen canvas pooling"
          sublabel="Evicts hidden pages from GPU memory immediately"
          direction="up-left"
        />
      </div>
    </section>
  )
}

