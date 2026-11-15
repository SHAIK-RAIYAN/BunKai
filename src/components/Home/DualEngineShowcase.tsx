import { motion } from 'motion/react'

const engines = [
  {
    number: '01',
    name: 'EPUB',
    subtitle: 'A continuous reading experience',
    title: 'Stay in the flow.',
    description:
      'Read from one chapter into the next without interrupted page turns. Adjust your reading pace and return to the exact place where you left off.',
    features: [
      'Continuous vertical reading',
      'Adjustable auto-scroll',
      'Precise reading-position restoration',
    ],
  },
  {
    number: '02',
    name: 'PDF',
    subtitle: 'A faithful document experience',
    title: 'Every page, as intended.',
    description:
      'Read research papers, textbooks and long-form documents in a dedicated page-based viewer, with the original document structure kept in view.',
    features: [
      'Page-based document navigation',
      'Text selection and copying',
      'Dark reading options',
    ],
  },
]

export function DualEngineShowcase() {
  return (
    <section
      id="dual-engine"
      className="w-full border-t border-[var(--border-color)]"
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-24 sm:px-6 md:py-32 lg:px-8">
        {/* Section introduction */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="mb-16 max-w-3xl md:mb-20"
        >
          <span className="mb-5 block text-[10px] font-mono uppercase tracking-[0.22em] text-[var(--text-muted)] sm:text-xs">
            Two ways to read
          </span>
          <h2 className="font-serif text-3xl font-normal leading-tight tracking-tight text-[var(--text-primary)] sm:text-5xl md:text-6xl">
            Different formats. <br />
            <span className="italic">Thoughtfully handled.</span>
          </h2>
          <p className="mt-6 max-w-2xl text-sm leading-[1.85] text-[var(--text-muted)] sm:text-base">
            Books and documents have different ways of being read. BunKai gives EPUB and PDF
            their own dedicated reading experiences.
          </p>
        </motion.div>

        {/* Two editorial columns */}
        <div className="grid grid-cols-1 gap-14 md:grid-cols-2 md:gap-12 lg:gap-20">
          {engines.map((engine, index) => (
            <motion.article
              key={engine.number}
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{
                duration: 0.65,
                delay: index * 0.12,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="min-w-0"
            >
              {/* Engine identity */}
              <div className="flex items-center justify-between border-t border-[var(--border-color)] pt-5">
                <span className="font-mono text-xs tracking-widest text-[var(--text-muted)]">
                  {engine.number}
                </span>
                <span className="font-mono text-xs font-semibold tracking-[0.2em] text-[var(--text-muted)]">
                  {engine.name}
                </span>
              </div>

              {/* Main copy */}
              <div className="mt-10">
                <span className="text-xs text-[var(--text-faint)]">
                  {engine.subtitle}
                </span>
                <h3 className="mt-3 font-serif text-3xl leading-tight tracking-tight text-[var(--text-primary)] sm:text-4xl">
                  {engine.title}
                </h3>
                <p className="mt-5 max-w-lg text-sm leading-[1.85] text-[var(--text-muted)] sm:text-base">
                  {engine.description}
                </p>
              </div>

              {/* Reader benefits */}
              <ul className="mt-8 space-y-3">
                {engine.features.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-center gap-3 text-sm text-[var(--text-primary)]"
                  >
                    <span
                      aria-hidden="true"
                      className="h-px w-5 shrink-0 bg-[var(--text-muted)]"
                    />
                    {feature}
                  </li>
                ))}
              </ul>

              {/* Visual reading preview */}
              {index === 0 ? (
                <div className="mt-10 min-h-[210px] bg-[var(--surface-raised)] px-6 py-8 sm:px-8 sm:py-10">
                  <div className="mb-8 flex items-center justify-between border-b border-[var(--border-color)] pb-4">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-[var(--text-muted)]">
                      A reading preview
                    </span>
                    <span className="text-[10px] font-mono text-[var(--text-faint)]">
                      EPUB
                    </span>
                  </div>
                  <p className="max-w-md font-serif text-lg italic leading-[1.75] text-[var(--text-primary)] sm:text-xl">
                    “The morning wind forever blows, the poem of creation is uninterrupted;
                    but few are the ears that hear it.”
                  </p>
                  <span className="mt-5 block text-[10px] font-mono uppercase tracking-wider text-[var(--text-faint)]">
                    Henry David Thoreau · Walden
                  </span>
                </div>
              ) : (
                <div
                  className="mt-10 min-h-[210px] bg-[var(--surface-raised)] px-6 py-8 sm:px-8 sm:py-10"
                  aria-label="Illustration of a PDF document page"
                >
                  <div className="mb-8 flex items-center justify-between border-b border-[var(--border-color)] pb-4">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-[var(--text-muted)]">
                      Document preview
                    </span>
                    <span className="text-[10px] font-mono text-[var(--text-faint)]">
                      PDF
                    </span>
                  </div>
                  <div className="grid grid-cols-[1fr_0.7fr] gap-5">
                    <div className="space-y-3" aria-hidden="true">
                      <div className="h-2 w-4/5 bg-[var(--text-muted)] opacity-70" />
                      <div className="h-px w-full bg-[var(--border-color)]" />
                      <div className="h-1.5 w-full bg-[var(--text-faint)] opacity-50" />
                      <div className="h-1.5 w-11/12 bg-[var(--text-faint)] opacity-50" />
                      <div className="h-1.5 w-4/5 bg-[var(--text-faint)] opacity-50" />
                      <div className="h-1.5 w-full bg-[var(--text-faint)] opacity-50" />
                      <div className="h-1.5 w-3/4 bg-[var(--text-faint)] opacity-50" />
                    </div>
                    <div
                      className="flex aspect-square items-center justify-center border border-[var(--border-color)]"
                      aria-hidden="true"
                    >
                      <span className="font-serif text-2xl text-[var(--text-muted)]">
                        Fig.
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  )
}
