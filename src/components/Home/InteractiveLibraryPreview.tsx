import { motion } from 'motion/react'
import { BookCard3D } from './BookCard3D'

export interface InteractiveLibraryPreviewProps {
  onOpenLibrary: () => void
}

const sampleBooks = [
  {
    title: 'The Metamorphosis',
    author: 'Franz Kafka',
    format: 'EPUB' as const,
    year: '1915',
    coverImage: '/images/noir-reading.jpg',
  },
  {
    title: 'Beyond Good and Evil',
    author: 'Friedrich Nietzsche',
    format: 'EPUB' as const,
    year: '1886',
    coverImage: '/images/golden-ratio-fresco.jpg',
  },
  {
    title: 'Meditations',
    author: 'Marcus Aurelius',
    format: 'PDF' as const,
    year: '180 CE',
    coverImage: '/images/starry-night-field.webp',
  },
  {
    title: 'The Open Road',
    author: 'Walt Whitman',
    format: 'PDF' as const,
    year: '1856',
    coverImage: '/images/surreal-staircase.webp',
  },
]

export function InteractiveLibraryPreview({
  onOpenLibrary,
}: InteractiveLibraryPreviewProps) {
  return (
    <section
      id="library-preview"
      className="w-full border-t border-[var(--border-color)]"
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-24 sm:px-6 md:py-32 lg:px-8">
        {/* Editorial section header */}
        <div className="mb-14 flex flex-col gap-7 sm:flex-row sm:items-end sm:justify-between md:mb-20">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.65 }}
            className="max-w-2xl"
          >
            <span className="mb-5 block text-[10px] font-mono uppercase tracking-[0.22em] text-[var(--text-muted)] sm:text-xs">
              A place for your books
            </span>
            <h2 className="font-serif text-3xl leading-tight tracking-tight text-[var(--text-primary)] sm:text-4xl md:text-5xl">
              Make room for <br />
              <span className="italic">the next chapter.</span>
            </h2>
            <p className="mt-5 max-w-xl text-sm leading-[1.85] text-[var(--text-muted)] sm:text-base">
              Bring your EPUB books and PDFs into one personal reading space.
              Your collection stays close at hand.
            </p>
          </motion.div>

          <button
            type="button"
            onClick={onOpenLibrary}
            className="inline-flex min-h-11 w-fit shrink-0 items-center gap-3 border-b border-[var(--text-primary)] pb-2 text-xs font-mono uppercase tracking-wider text-[var(--text-primary)] transition-opacity hover:opacity-60"
          >
            Open your library <span aria-hidden="true">↗</span>
          </button>
        </div>

        {/* Responsive collection */}
        <div className="grid grid-cols-2 justify-items-center gap-x-4 gap-y-12 sm:gap-x-8 lg:grid-cols-4 lg:gap-x-10">
          {sampleBooks.map((book, index) => (
            <motion.div
              key={book.title}
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{
                duration: 0.55,
                delay: index * 0.09,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="w-full min-w-0 max-w-[230px]"
            >
              <BookCard3D
                title={book.title}
                author={book.author}
                format={book.format}
                year={book.year}
                coverImage={book.coverImage}
                onSelect={onOpenLibrary}
              />
            </motion.div>
          ))}
        </div>

        <p className="mt-10 text-center text-[10px] font-mono uppercase tracking-widest text-[var(--text-faint)]">
          A few familiar titles · Your own collection stays yours
        </p>
      </div>
    </section>
  )
}
