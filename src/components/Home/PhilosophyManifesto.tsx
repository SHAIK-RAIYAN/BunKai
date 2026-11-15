import { motion } from 'motion/react'
import { AnimatedImageStrips } from './AnimatedImageStrips'
import { CurvedArrow } from './CurvedArrow'

export function PhilosophyManifesto() {
  return (
    <section id="philosophy" className="py-24 md:py-36 px-4 sm:px-6 md:px-8 max-w-7xl mx-auto select-none border-t border-neutral-800/80">
      {/* Title & Philosophy Header */}
      <div className="flex flex-col gap-3 max-w-3xl mb-16">
        <span className="text-xs font-mono uppercase tracking-widest text-neutral-400">
          The Anti-Cloud Manifesto
        </span>
        <h2 className="text-3xl sm:text-5xl md:text-6xl font-serif font-normal text-white tracking-tight">
          Literature belongs to you, <br />
          <span className="italic font-light text-neutral-400">not a cloud server.</span>
        </h2>
        <p className="text-base sm:text-lg text-neutral-400 font-sans leading-relaxed">
          Contemporary reading apps have transformed into surveillance platforms that track every page turn,
          require mandatory accounts, and lock your library behind subscription paywalls.
          BunKai is engineered on the counter-principle: absolute privacy and local sovereignty.
        </p>
      </div>

      {/* Third Sliced Strip Reveal Component: Serene Adaline Landscape */}
      <div className="relative mb-20">
        <div className="absolute -top-12 left-6 z-30">
          <CurvedArrow
            badge="Serene Sanctuary"
            label="Zero telemetry, pure reading"
            sublabel="Zero network requests during reading sessions"
            direction="down-right"
          />
        </div>

        <AnimatedImageStrips
          src="/images/adaline-landscape.jpg"
          alt="Serene minimal landscape with solitary bench by lake"
          stripCount={18}
          direction="center-out"
          scaleFrom={1.35}
          scaleTo={1.0}
          scrub={1.2}
          aspectRatio="aspect-[16/9] sm:aspect-[21/9]"
          caption="Fig. 03 — Serene Contemplation & Uninterrupted Solitude in Reading"
          className="w-full shadow-2xl"
        />
      </div>

      {/* The 3 Pillars Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="flex flex-col gap-3 p-6 rounded-2xl bg-neutral-900/40 border border-neutral-800/80"
        >
          <span className="text-xs font-mono text-neutral-400">PILLAR 01</span>
          <h3 className="text-xl font-serif text-white">Local Hardware Sovereignty</h3>
          <p className="text-sm text-neutral-400 leading-relaxed font-sans">
            Documents are parsed client-side using WebAssembly and Web Workers.
            Files are stored in your device's IndexedDB and never uploaded to any remote server.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="flex flex-col gap-3 p-6 rounded-2xl bg-neutral-900/40 border border-neutral-800/80"
        >
          <span className="text-xs font-mono text-neutral-400">PILLAR 02</span>
          <h3 className="text-xl font-serif text-white">Zero Cloud Latency</h3>
          <p className="text-sm text-neutral-400 leading-relaxed font-sans">
            Books open instantaneously even with Wi-Fi disabled or on airplane mode.
            State restoral occurs in under 4 milliseconds upon opening the tab.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="flex flex-col gap-3 p-6 rounded-2xl bg-neutral-900/40 border border-neutral-800/80"
        >
          <span className="text-xs font-mono text-neutral-400">PILLAR 03</span>
          <h3 className="text-xl font-serif text-white">Uncluttered Typography</h3>
          <p className="text-sm text-neutral-400 leading-relaxed font-sans">
            Carefully tuned line-height, kerning, and margin proportions honoring classical typesetting
            principles. Clean reading modes eliminate all toolbars.
          </p>
        </motion.div>
      </div>
    </section>
  )
}
