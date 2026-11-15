import { motion } from 'motion/react'
import { AnimatedImageStrips } from './AnimatedImageStrips'
import { CurvedArrow } from './CurvedArrow'

export function AtmosphereSection() {
  return (
    <section id="reveals" className="py-24 md:py-36 px-4 sm:px-6 md:px-8 max-w-7xl mx-auto select-none border-t border-neutral-800/80">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
        {/* Left Column: Editorial Philosophy & Midnight Focus */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-60px' }}
          transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
          className="lg:col-span-5 flex flex-col gap-6"
        >
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-neutral-400" />
            <span className="text-xs font-mono uppercase tracking-widest text-neutral-400">
              Midnight Reading • OLED True Black
            </span>
          </div>

          <h2 className="text-3xl sm:text-4xl md:text-5xl font-serif text-white tracking-tight leading-tight">
            Designed for the hours <br />
            <span className="italic font-light text-neutral-400">when the world is quiet.</span>
          </h2>

          <p className="text-base text-neutral-400 font-sans leading-relaxed">
            Standard software readers illuminate your room with washed-out grays and distracting toolbars.
            BunKai respects your circadian focus. Every background pixel turns completely off on OLED displays,
            allowing prose to hover with crystal clarity.
          </p>

          {/* Key Feature Callouts */}
          <div className="flex flex-col gap-3 pt-2">
            <div className="flex items-start gap-3">
              <span className="text-white font-mono text-sm mt-0.5">01</span>
              <div>
                <h4 className="text-sm font-mono font-semibold text-white uppercase tracking-wider">
                  Native Reading Mode
                </h4>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Engage full-screen immersion with a single click. Browser tabs, URL bars, and system chrome recede.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="text-white font-mono text-sm mt-0.5">02</span>
              <div>
                <h4 className="text-sm font-mono font-semibold text-white uppercase tracking-wider">
                  Adaptive Auto-Scroll
                </h4>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Sub-pixel vertical scroll pacing from 5px/s to 120px/s with instant pause on interaction.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="text-white font-mono text-sm mt-0.5">03</span>
              <div>
                <h4 className="text-sm font-mono font-semibold text-white uppercase tracking-wider">
                  Distraction-Free Controls
                </h4>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Floating settings pill disappears cleanly when clicking outside or engaging keyboard shortcuts.
                </p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Right Column: 24-Strip Noir Reveal Visual */}
        <div className="lg:col-span-7 relative">
          {/* Curved Arrow Annotation */}
          <div className="absolute -top-12 left-4 sm:left-12 z-30">
            <CurvedArrow
              badge="OLED Emitter-Off"
              label="Zero light bleed"
              sublabel="True #000000 background"
              direction="down-right"
            />
          </div>

          <AnimatedImageStrips
            src="/images/noir-reading.jpg"
            alt="Stylized noir character pouring a drink under atmospheric reading light"
            stripCount={24}
            direction="fan"
            scaleFrom={1.4}
            scaleTo={1.0}
            scrub={1.2}
            aspectRatio="aspect-[16/10] sm:aspect-[16/9]"
            caption="Fig. 02 — Midnight Noir Atmosphere & Emitter-Off OLED Reading"
            className="w-full shadow-2xl"
          />
        </div>
      </div>
    </section>
  )
}
