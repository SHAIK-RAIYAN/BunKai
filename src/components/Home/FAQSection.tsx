import { useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'

interface FAQItem {
  question: string
  answer: string
}

const FAQS: FAQItem[] = [
  {
    question: 'How does BunKai open EPUB and PDF files without software installation or an account?',
    answer:
      'BunKai executes entirely within modern web browsers using WebAssembly and client-side Web Workers. When you open an EPUB or PDF, parsing, layout computation, and rendering take place locally on your device hardware—no desktop installer, app download, or account registration is ever required.',
  },
  {
    question: 'Are my books, PDFs, or reading notes uploaded to an external server?',
    answer:
      'Never. BunKai is built on a strict local-first philosophy. Your documents and reading positions are stored directly in your browser’s private IndexedDB storage. Zero bytes of your book text, reading habits, or annotations are ever transmitted to any remote cloud server or analytics tracker.',
  },
  {
    question: 'How does the PDF image-preserving dark mode work without inverting photos?',
    answer:
      'Standard dark-mode browser extensions apply a blunt CSS filter that turns embedded photographs, charts, and illustrations into photographic negatives. BunKai parses PDF vector operator lists to selectively darken white backgrounds and typography while preserving full-color diagrams, figures, and photographs in their authentic colors.',
  },
  {
    question: 'What is continuous vertical EPUB reading vs traditional paginated reading?',
    answer:
      'Continuous mode stitches ebook chapters into an uninterrupted vertical stream without page-flip interruptions, ideal for modern reading and webtoon layouts. You can also switch to traditional paginated reading or activate hands-free auto-scrolling at speeds ranging from 5px/s to 120px/s.',
  },
  {
    question: 'Can I read offline or on airplane mode?',
    answer:
      'Yes. BunKai functions as a Progressive Web App (PWA). Once loaded, the reader engine, cached documents, and reader preferences are persisted locally, allowing you to read uninterrupted without an active internet connection.',
  },
  {
    question: 'Is BunKai free and open-source?',
    answer:
      'Yes. BunKai is 100% free and open-source under the MIT license with no paywalls, hidden fees, subscriptions, or advertisements.',
  },
]

export function FAQSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0)

  const toggle = (idx: number) => {
    setOpenIndex(openIndex === idx ? null : idx)
  }

  return (
    <section id="faq" className="w-full py-24 md:py-32 px-4 sm:px-6 md:px-8 max-w-6xl mx-auto border-t border-[var(--border-color)]">
      <div className="w-full flex flex-col gap-2 mb-16 text-center sm:text-left">
        <span className="text-xs font-mono uppercase tracking-widest text-[var(--text-muted)]">
          Frequently Asked Questions
        </span>
        <h2 className="text-3xl sm:text-4xl md:text-5xl font-serif text-[var(--text-primary)] tracking-tight">
          Everything you need to know.
        </h2>
        <p className="text-base text-[var(--text-muted)] max-w-2xl">
          Answers to common questions about document privacy, rendering engines, and reading modes.
        </p>
      </div>

      <div className="w-full divide-y divide-[var(--border-color)] border-y border-[var(--border-color)]">
        {FAQS.map((item, idx) => {
          const isOpen = openIndex === idx
          return (
            <div key={item.question} className="w-full">
              <button
                onClick={() => toggle(idx)}
                aria-expanded={isOpen}
                className="w-full flex items-center justify-between text-left gap-4 group focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--cta-bg)] py-5"
              >
                <span className="text-base sm:text-lg font-serif text-[var(--text-primary)] group-hover:text-[var(--text-muted)] transition-colors pr-4">
                  {item.question}
                </span>
                <span
                  className="w-6 h-6 rounded-full border border-[var(--border-color)] flex items-center justify-center text-xs font-mono text-[var(--text-muted)] shrink-0 transition-transform duration-200"
                  style={{
                    transform: isOpen ? 'rotate(45deg)' : 'rotate(0deg)',
                  }}
                >
                  +
                </span>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
                    className="overflow-hidden w-full"
                  >
                    <p className="pt-3.5 pr-10 text-sm sm:text-base font-sans text-[var(--text-muted)] leading-relaxed max-w-4xl">
                      {item.answer}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>
    </section>
  )
}

