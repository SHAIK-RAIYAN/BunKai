import { motion } from 'motion/react'
import { AnimatedImageStrips } from './AnimatedImageStrips'

export function AtmosphereSection() {
  return (
    <section
      id="midnight-focus"
      className="w-full border-t border-[var(--border-color)]"
    >
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-12 px-4 py-24 sm:px-6 md:gap-16 md:py-32 lg:grid-cols-12 lg:px-8">
        {/* Editorial text */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.35 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-5"
        >
          <span className="mb-5 block text-[10px] font-mono uppercase tracking-[0.22em] text-[var(--text-muted)] sm:text-xs">
            The reading experience
          </span>
          <h2 className="max-w-lg font-serif text-3xl leading-[1.13] tracking-tight text-[var(--text-primary)] sm:text-4xl md:text-5xl">
            A little less noise. <br />
            <span className="italic">A little more focus.</span>
          </h2>
          <p className="mt-6 max-w-md text-sm leading-[1.9] text-[var(--text-muted)] sm:text-base">
            Settle into your book without a busy interface pulling your attention elsewhere.
            BunKai gives the words room and lets you read at your own pace.
          </p>

          {/* Two real reader benefits */}
          <div className="mt-10 space-y-7">
            <div className="grid grid-cols-[32px_1fr] gap-3">
              <span className="pt-0.5 font-mono text-xs text-[var(--text-faint)]">
                01
              </span>
              <div>
                <h3 className="font-serif text-lg text-[var(--text-primary)]">
                  A quieter interface
                </h3>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-[var(--text-muted)]">
                  Keep controls unobtrusive and give the reading area the attention it deserves.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-[32px_1fr] gap-3">
              <span className="pt-0.5 font-mono text-xs text-[var(--text-faint)]">
                02
              </span>
              <div>
                <h3 className="font-serif text-lg text-[var(--text-primary)]">
                  Read at your own pace
                </h3>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-[var(--text-muted)]">
                  Move through your books naturally or use adjustable auto-scroll when you prefer.
                </p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Atmospheric image */}
        <motion.div
          initial={{ opacity: 0, y: 22 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.8, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="min-w-0 lg:col-span-7"
        >
          <AnimatedImageStrips
            src="/images/noir-reading.jpg"
            alt="A solitary reader in a quiet, atmospheric interior"
            aspectRatio="aspect-[16/11] sm:aspect-[16/10]"
            stripCount={16}
            direction="fan"
            scaleFrom={1.12}
            scaleTo={1}
            scrub={0.35}
            startTrigger="top 85%"
            endTrigger="center 60%"
            className="w-full"
          />
        </motion.div>
      </div>
    </section>
  )
}
