import { motion } from 'motion/react'
import { CurvedArrow } from './CurvedArrow'

export function PhilosophyManifesto() {
  return (
    <section
      id="philosophy"
      className="w-full border-t border-[var(--border-color)]"
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-24 sm:px-6 md:py-32 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          className="relative isolate aspect-[4/5] rounded-2xl w-full  sm:aspect-[16/9] lg:aspect-[2/1]"
        >
          {/* Monochrome artwork */}
          <img
            src="/images/starry-night-field.webp"
            alt="A solitary figure beneath an expansive night sky"
            loading="lazy"
            decoding="async"
            className="absolute rounded-xl inset-0 h-full w-full object-cover object-center contrast-[1.08] brightness-[0.72]"
          />

          {/* Readability gradient, without a visible image frame */}
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(0,0,0,0.04) 0%, rgba(0,0,0,0.06) 25%, rgba(0,0,0,0.58) 100%)',
            }}
          />

          {/* Arrow integrated into the composition */}
          <div className="absolute -right-5 top-6 z-20 hidden sm:block md:-right-10 md:-top-32">
            <CurvedArrow
              label="Keep what you read, yours."
              direction="down-left"
              className="!text-white/90"
            />
          </div>

          {/* Main philosophy message */}
          <div className="absolute inset-x-0 bottom-0 z-10 p-6 sm:p-10 md:p-14 lg:p-16">
            <div className="max-w-2xl">
              <span className="mb-5 block text-[10px] font-mono uppercase tracking-[0.22em] text-white/65 sm:text-xs">
                A different way to read
              </span>
              <h2 className="font-serif text-3xl font-normal leading-[1.1] tracking-tight text-white sm:text-4xl md:text-5xl lg:text-6xl">
                Your reading <br /> belongs to you.
              </h2>
              <p className="mt-5 max-w-xl text-sm leading-[1.85] text-white/75 sm:text-base">
                Your books, your documents and your reading space. BunKai is built around a simple idea:
                your personal library should stay under your control.
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
