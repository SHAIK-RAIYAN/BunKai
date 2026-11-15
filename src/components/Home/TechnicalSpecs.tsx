import { motion } from 'motion/react'

export function TechnicalSpecs() {
  const specs = [
    { label: 'Document Formats', value: 'EPUB 2.0 / 3.0, PDF 1.3 — 2.0' },
    { label: 'Rendering Pipeline', value: 'Dual-Engine: epub.js continuous + PDF.js TanStack Virtual' },
    { label: 'Memory Footprint', value: '< 95 MB stable working set via virtualized DOM pooling' },
    { label: 'Persistence Layer', value: 'Local IndexedDB with binary chunking via idb-keyval' },
    { label: 'Dark Mode Optics', value: 'Non-destructive OLED true black (#000000) with image preservation' },
    { label: 'Auto-Scroll Mechanism', value: 'Delta-time compensated requestAnimationFrame physics loop' },
    { label: 'CFI Bookmark Precision', value: 'Intra-chapter exact canonical fragment coordinate tracking' },
    { label: 'Network Latency', value: '0.00ms (100% offline-first PWA enabled)' },
    { label: 'Typography Engine', value: '-webkit-font-smoothing: antialiased, optical rhythm' },
    { label: 'Telemetry & Tracking', value: 'None (Zero analytics cookies, zero cloud beaconing)' },
  ]

  return (
    <section id="specs" className="py-24 md:py-36 px-4 sm:px-6 md:px-8 max-w-7xl mx-auto select-none border-t border-neutral-800/80">
      <div className="flex flex-col gap-3 max-w-3xl mb-16">
        <span className="text-xs font-mono uppercase tracking-widest text-neutral-400">
          Architecture & Specifications
        </span>
        <h2 className="text-3xl sm:text-5xl font-serif text-white tracking-tight">
          Engineered for longevity.
        </h2>
        <p className="text-sm sm:text-base text-neutral-400 font-sans leading-relaxed">
          Detailed technical specifications of the BunKai runtime environment.
        </p>
      </div>

      {/* High-density Monospace Spec Sheet Table */}
      <div className="rounded-2xl border border-neutral-800 bg-neutral-950/60 overflow-hidden divide-y divide-neutral-800/80 shadow-2xl">
        {specs.map((spec, i) => (
          <motion.div
            key={spec.label}
            initial={{ opacity: 0, x: -10 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.35, delay: i * 0.04 }}
            className="flex flex-col sm:flex-row sm:items-center justify-between p-4 sm:p-5 hover:bg-neutral-900/40 transition-colors"
          >
            <span className="text-xs font-mono uppercase tracking-wider text-neutral-400">
              {spec.label}
            </span>
            <span className="text-xs sm:text-sm font-mono text-white font-medium mt-1 sm:mt-0">
              {spec.value}
            </span>
          </motion.div>
        ))}
      </div>
    </section>
  )
}

