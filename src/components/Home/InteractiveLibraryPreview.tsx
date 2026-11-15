import { useState } from 'react'
import { motion } from 'motion/react'
import { BookCard3D } from './BookCard3D'
import { CurvedArrow } from './CurvedArrow'

export interface InteractiveLibraryPreviewProps {
  onOpenLibrary: () => void
}

type ThemeVariant = 'oled' | 'charcoal' | 'paper'

export function InteractiveLibraryPreview({ onOpenLibrary }: InteractiveLibraryPreviewProps) {
  const [selectedTheme, setSelectedTheme] = useState<ThemeVariant>('oled')

  const sampleBooks = [
    {
      title: 'The Metamorphosis',
      author: 'Franz Kafka',
      format: 'EPUB' as const,
      year: '1915',
      progress: 78,
      pagesOrChapters: '3 Chapters • 22k words',
      accentLabel: 'Existentialist Fiction',
      coverImage: '/images/noir-reading.jpg',
    },
    {
      title: 'Beyond Good and Evil',
      author: 'Friedrich Nietzsche',
      format: 'EPUB' as const,
      year: '1886',
      progress: 42,
      pagesOrChapters: '9 Parts • 296 Aphorisms',
      accentLabel: 'Philosophy of Mind',
      coverImage: '/images/golden-ratio-fresco.jpg',
    },
    {
      title: 'Meditations',
      author: 'Marcus Aurelius',
      format: 'PDF' as const,
      year: '180 CE',
      progress: 94,
      pagesOrChapters: '12 Books • 180 Pages',
      accentLabel: 'Stoic Reflections',
      coverImage: '/images/adaline-landscape.jpg',
    },
    {
      title: 'Principia Mathematica',
      author: 'Isaac Newton',
      format: 'PDF' as const,
      year: '1687',
      progress: 19,
      pagesOrChapters: '3 Books • 540 Pages',
      accentLabel: 'Classical Mechanics',
      coverImage: '/images/golden-ratio-fresco.jpg',
    },
  ]

  return (
    <section className="py-24 md:py-36 px-4 sm:px-6 md:px-8 max-w-7xl mx-auto select-none border-t border-neutral-800/80">
      {/* Header & Theme Switcher Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-16">
        <div className="flex flex-col gap-2 max-w-2xl">
          <span className="text-xs font-mono uppercase tracking-widest text-neutral-400">
            Document Catalog • Offline Local Storage
          </span>
          <h2 className="text-3xl sm:text-5xl font-serif text-white tracking-tight">
            Your personal literary library.
          </h2>
          <p className="text-sm sm:text-base text-neutral-400 font-sans leading-relaxed">
            Every document you open is safely cached in your browser's private IndexedDB.
            Inspect the tactile 3D books below and preview theme renders.
          </p>
        </div>

        {/* Live Theme Preview Pill Controls */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-neutral-900 border border-neutral-800 self-start md:self-auto">
          <button
            onClick={() => setSelectedTheme('oled')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider transition-all ${
              selectedTheme === 'oled'
                ? 'bg-black text-white border border-neutral-700 shadow-md'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            OLED Black
          </button>
          <button
            onClick={() => setSelectedTheme('charcoal')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider transition-all ${
              selectedTheme === 'charcoal'
                ? 'bg-neutral-800 text-white border border-neutral-600 shadow-md'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            Charcoal
          </button>
          <button
            onClick={() => setSelectedTheme('paper')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider transition-all ${
              selectedTheme === 'paper'
                ? 'bg-[#f6f5f0] text-black border border-[#e5e3d8] shadow-md'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            Warm Paper
          </button>
        </div>
      </div>

      {/* 3D Books Grid Showcase */}
      <div className="relative">
        {/* Curved Arrow Annotation */}
        <div className="hidden lg:block absolute -top-12 right-8 z-30">
          <CurvedArrow
            badge="Local Persistence"
            label="Exact reading location saved"
            sublabel="Restored to the pixel upon return"
            direction="down-left"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 justify-items-center">
          {sampleBooks.map((book, idx) => (
            <motion.div
              key={book.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: idx * 0.1 }}
            >
              <BookCard3D
                title={book.title}
                author={book.author}
                format={book.format}
                year={book.year}
                progress={book.progress}
                pagesOrChapters={book.pagesOrChapters}
                accentLabel={book.accentLabel}
                coverImage={book.coverImage}
                themeVariant={selectedTheme}
                onSelect={onOpenLibrary}
              />
            </motion.div>
          ))}
        </div>
      </div>

      {/* Bottom Action Row */}
      <div className="mt-14 flex items-center justify-center">
        <button
          onClick={onOpenLibrary}
          className="px-6 py-3 rounded-xl text-xs font-mono font-semibold tracking-wider uppercase bg-white text-black hover:bg-neutral-200 transition-all active:scale-[0.98] shadow-lg flex items-center gap-2"
        >
          <span>Launch Full Document Library</span>
          <span className="text-sm">→</span>
        </button>
      </div>
    </section>
  )
}

