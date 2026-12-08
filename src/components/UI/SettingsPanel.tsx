import { useState, lazy, Suspense } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { useTheme } from '../../context/ThemeContext'
import { DynamicNumber } from './DynamicNumber'
import { AnimatedCloseIcon } from './Icons'

const LazyAiSettingsSheet = lazy(() =>
  import('../Ask/AiSettingsSheet').then((m) => ({ default: m.AiSettingsSheet })),
)

interface SettingsPanelProps {
  isOpen: boolean
  onClose: () => void
  onReturnToLibrary?: () => void
  format?: 'epub' | 'pdf'
  isImmersive?: boolean
  onToggleImmersive?: () => void
}

const FONT_FAMILIES = ['Helvetica', 'Georgia', 'Merriweather', 'Charter', 'Inter']

export function SettingsPanel({
  isOpen,
  onClose,
  onReturnToLibrary,
  format = 'epub',
  isImmersive = false,
  onToggleImmersive,
}: SettingsPanelProps) {
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false)
  const {
    currentTheme,
    setCurrentTheme,
    fontSize,
    setFontSize,
    fontFamily,
    setFontFamily,
    epubReadingMode,
    setEpubReadingMode,
    pdfAppearanceMode,
    setPdfAppearanceMode,
    pdfImageTreatment,
    setPdfImageTreatment,
    autoScrollSpeed,
    setAutoScrollSpeed,
  } = useTheme()

  const isLight = currentTheme === 'light'

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs"
            onClick={onClose}
            aria-hidden="true"
          />

          {/* Panel */}
          <motion.div
            initial={{ opacity: 0, x: 20, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 20, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className={`fixed top-16 right-4 z-50 w-88 max-h-[85vh] overflow-y-auto rounded-2xl border backdrop-blur-xl shadow-[0px_0px_0px_1px_rgba(0,0,0,0.06),0px_1px_1px_-0.5px_rgba(0,0,0,0.06),0px_3px_3px_-1.5px_rgba(0,0,0,0.06),0px_6px_6px_-3px_rgba(0,0,0,0.06),0px_12px_12px_-6px_rgba(0,0,0,0.06),0px_24px_24px_-12px_rgba(0,0,0,0.06)] ${
              isLight
                ? 'bg-white/95 border-gray-200 text-gray-900'
                : 'bg-zinc-900/95 border-white/10 text-white'
            }`}
          >
            <div className="p-6">
              {/* Header */}
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-base font-semibold tracking-tight">Reading Preferences</h2>
                  <p className="text-[11px] opacity-60">Personalized reading & document settings</p>
                </div>
                <button
                  onClick={onClose}
                  className="p-1.5 rounded-lg opacity-60 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                  aria-label="Close settings"
                >
                  <AnimatedCloseIcon size={16} />
                </button>
              </div>

              {/* Reading Mode Button */}
              {onToggleImmersive && (
                <div className="mb-6 pb-5 border-b border-white/10 dark:border-white/10">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold tracking-wide">Reading Mode</span>
                    {isImmersive && (
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 border border-emerald-500/20">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] opacity-60 mb-3">
                    Expands the tab to full screen and removes all distractions for an immersive reading experience.
                  </p>
                  <button
                    onClick={() => {
                      onToggleImmersive()
                      onClose()
                    }}
                    className={`w-full py-2.5 px-3.5 rounded-xl text-xs font-medium flex items-center justify-between border transition-all active:scale-[0.98] shadow-xs ${
                      isImmersive
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500 dark:text-emerald-400 hover:bg-emerald-500/20'
                        : isLight
                          ? 'bg-gray-900 text-white border-gray-900 hover:bg-black shadow-sm'
                          : 'bg-white text-zinc-950 border-white hover:bg-gray-100 shadow-sm'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-semibold">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                        {isImmersive ? (
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        ) : (
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
                        )}
                      </svg>
                      <span>{isImmersive ? 'Exit Reading Mode' : 'Reading Mode'}</span>
                    </div>
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                      isImmersive
                        ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                        : isLight
                          ? 'bg-white/20 text-white'
                          : 'bg-zinc-900/10 text-zinc-900'
                    }`}>
                      {isImmersive ? 'Esc to exit' : 'Fullscreen'}
                    </span>
                  </button>
                </div>
              )}

              {/* Theme Selection */}
              <div className="mb-6">
                <label className="block text-xs font-medium mb-2.5 opacity-80">Application Theme</label>
                <div className="flex gap-2">
                  {(['oled', 'dark', 'light'] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setCurrentTheme(t)}
                      className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium transition-transform active:scale-[0.97] transition-colors ${
                        currentTheme === t
                          ? isLight
                            ? 'bg-gray-900 text-white'
                            : 'bg-white/25 text-white shadow-sm'
                          : isLight
                            ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            : 'bg-white/5 text-gray-300 hover:bg-white/10'
                      }`}
                    >
                      {t === 'oled' ? 'OLED' : t.charAt(0).toUpperCase() + t.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              {/* EPUB Specific Settings */}
              {format === 'epub' && (
                <>
                  {/* EPUB Reading Mode: Paginated vs Continuous */}
                  <div className="mb-6">
                    <label className="block text-xs font-medium mb-2.5 opacity-80">EPUB Reading Mode</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => setEpubReadingMode('paginated')}
                        className={`px-3 py-2 rounded-lg text-xs font-medium transition-transform active:scale-[0.97] transition-colors ${
                          epubReadingMode === 'paginated'
                            ? isLight
                              ? 'bg-gray-900 text-white'
                              : 'bg-white/25 text-white'
                            : isLight
                              ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                              : 'bg-white/5 text-gray-300 hover:bg-white/10'
                        }`}
                      >
                        Paginated
                      </button>
                      <button
                        onClick={() => setEpubReadingMode('continuous')}
                        className={`px-3 py-2 rounded-lg text-xs font-medium transition-transform active:scale-[0.97] transition-colors ${
                          epubReadingMode === 'continuous'
                            ? isLight
                              ? 'bg-gray-900 text-white'
                              : 'bg-white/25 text-white'
                            : isLight
                              ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                              : 'bg-white/5 text-gray-300 hover:bg-white/10'
                        }`}
                      >
                        Continuous
                      </button>
                    </div>
                  </div>

                  {/* Font Size */}
                  <div className="mb-6">
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-medium opacity-80">Font Size</label>
                      <span className="text-xs font-mono tabular-nums opacity-60">
                        <DynamicNumber value={fontSize} suffix="%" />
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => setFontSize(Math.max(80, fontSize - 5))}
                        className="px-2.5 py-1 rounded bg-black/5 dark:bg-white/10 text-xs font-medium"
                      >
                        −
                      </button>
                      <input
                        type="range"
                        min="80"
                        max="160"
                        step="5"
                        value={fontSize}
                        onChange={(e) => setFontSize(Number(e.target.value))}
                        className="flex-1 h-1.5 rounded-lg appearance-none cursor-pointer bg-gray-200 dark:bg-zinc-700"
                      />
                      <button
                        onClick={() => setFontSize(Math.min(160, fontSize + 5))}
                        className="px-2.5 py-1 rounded bg-black/5 dark:bg-white/10 text-xs font-medium"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Font Family */}
                  <div className="mb-6">
                    <label className="block text-xs font-medium mb-2 opacity-80">Font Family</label>
                    <div className="grid grid-cols-2 gap-2">
                      {FONT_FAMILIES.map((fam) => (
                        <button
                          key={fam}
                          onClick={() => setFontFamily(fam)}
                          className={`px-3 py-2 rounded-lg text-xs text-left font-medium transition-transform active:scale-[0.97] transition-colors truncate ${
                            fontFamily === fam
                              ? isLight
                                ? 'bg-gray-900 text-white'
                                : 'bg-white/20 text-white'
                              : isLight
                                ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                : 'bg-white/5 text-gray-300 hover:bg-white/10'
                          }`}
                          style={{ fontFamily: fam }}
                        >
                          {fam}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* PDF Specific Settings */}
              {format === 'pdf' && (
                <>
                  {/* PDF Appearance Mode */}
                  <div className="mb-6">
                    <label className="block text-xs font-medium mb-2.5 opacity-80">PDF Appearance</label>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        onClick={() => setPdfAppearanceMode('original')}
                        className={`px-2 py-2 rounded-lg text-xs font-medium transition-transform active:scale-[0.97] transition-colors text-center ${
                          pdfAppearanceMode === 'original'
                            ? isLight
                              ? 'bg-gray-900 text-white'
                              : 'bg-white/25 text-white'
                            : isLight
                              ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                              : 'bg-white/5 text-gray-300 hover:bg-white/10'
                        }`}
                      >
                        Original
                      </button>
                      <button
                        onClick={() => setPdfAppearanceMode('dark')}
                        className={`px-2 py-2 rounded-lg text-xs font-medium transition-transform active:scale-[0.97] transition-colors text-center ${
                          pdfAppearanceMode === 'dark'
                            ? isLight
                              ? 'bg-gray-900 text-white'
                              : 'bg-white/25 text-white'
                            : isLight
                              ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                              : 'bg-white/5 text-gray-300 hover:bg-white/10'
                        }`}
                      >
                        Dark
                      </button>
                      <button
                        onClick={() => setPdfAppearanceMode('oled')}
                        className={`px-2 py-2 rounded-lg text-xs font-medium transition-transform active:scale-[0.97] transition-colors text-center ${
                          pdfAppearanceMode === 'oled'
                            ? isLight
                              ? 'bg-gray-900 text-white'
                              : 'bg-white/25 text-white shadow-sm ring-1 ring-white/20'
                            : isLight
                              ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                              : 'bg-white/5 text-gray-300 hover:bg-white/10'
                        }`}
                      >
                        OLED
                      </button>
                    </div>
                  </div>

                  {/* Embedded Image Treatment (active when dark or oled mode enabled) */}
                  {(pdfAppearanceMode === 'dark' || pdfAppearanceMode === 'oled') && (
                    <div className="mb-6 p-3 rounded-xl border border-white/5 bg-white/[0.02]">
                      <label className="block text-xs font-medium mb-1.5 opacity-80">
                        Embedded Image Treatment
                      </label>
                      <p className="text-[11px] opacity-60 mb-3">
                        Preserve photos & diagrams in original colors while text remains {pdfAppearanceMode === 'oled' ? 'pitch-black OLED' : 'darkened'}.
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => setPdfImageTreatment('preserve')}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-transform active:scale-[0.97] transition-colors ${
                            pdfImageTreatment === 'preserve'
                              ? isLight
                                ? 'bg-gray-900 text-white'
                                : 'bg-white/20 text-white'
                              : 'opacity-50 hover:opacity-100'
                          }`}
                        >
                          Preserve Original
                        </button>
                        <button
                          onClick={() => setPdfImageTreatment('transform')}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-transform active:scale-[0.97] transition-colors ${
                            pdfImageTreatment === 'transform'
                              ? isLight
                                ? 'bg-gray-900 text-white'
                                : 'bg-white/20 text-white'
                              : 'opacity-50 hover:opacity-100'
                          }`}
                        >
                          Transform
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Auto Scroll Default Speed */}
              <div className="mb-6">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-medium opacity-80">Default Auto-Scroll Speed</label>
                  <span className="text-xs font-mono tabular-nums opacity-60">
                    <DynamicNumber value={autoScrollSpeed} suffix=" px/s" />
                  </span>
                </div>
                <input
                  type="range"
                  min="2"
                  max="150"
                  step="1"
                  value={autoScrollSpeed}
                  onChange={(e) => setAutoScrollSpeed(Math.max(2, Number(e.target.value)))}
                  className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-gray-200 dark:bg-zinc-700"
                />
              </div>

              {/* AI & Models Row */}
              <div className="mb-4 pt-3 border-t border-white/10 flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium opacity-85">AI &amp; Models</div>
                  <div className="text-[10px] opacity-50">Providers, keys, indexing &amp; storage</div>
                </div>
                <button
                  type="button"
                  onClick={() => setAiSettingsOpen(true)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                    isLight
                      ? 'bg-zinc-900 text-white hover:bg-black'
                      : 'bg-white/15 text-white hover:bg-white/25'
                  }`}
                >
                  Open AI settings
                </button>
              </div>

              {/* Actions Footer */}
              <div className="pt-4 border-t border-white/10 flex flex-col gap-2">
                {import.meta.env.DEV &&
                  typeof window !== 'undefined' &&
                  new URLSearchParams(window.location.search).get('ragdebug') === '1' && (
                    <div className="flex flex-col gap-1.5">
                      <button
                        onClick={async () => {
                          const win = window as Window & {
                            __bunkaiActiveDoc?: { documentMeta: import('../../types').DocumentMetadata; fileBlob: Blob }
                          }
                          const active = win.__bunkaiActiveDoc
                          if (!active) {
                            console.warn('[RAG Debug] Open a book first.')
                            return
                          }
                          const t0 = performance.now()
                          const { chunkBookUnits } = await import('../../rag/ingest/chunker.ts')
                          if (active.documentMeta.format === 'epub') {
                            const { extractEpubUnits } = await import('../../rag/ingest/epubExtractor.ts')
                            const res = await extractEpubUnits(active.documentMeta, active.fileBlob)
                            const chunked = chunkBookUnits(active.documentMeta.id, res.title, 'epub', res.units)
                            console.log('[RAG Debug EPUB]', {
                              ms: Math.round(performance.now() - t0),
                              units: res.units.length,
                              skippedUnits: res.skippedUnits,
                              chunks: chunked.chunks.length,
                              parents: chunked.parents.length,
                              totalChars: chunked.totalChars,
                              first5: chunked.chunks.slice(0, 5),
                            })
                          } else {
                            const { extractPdfUnits } = await import('../../rag/ingest/pdfExtractor.ts')
                            const res = await extractPdfUnits(active.documentMeta, active.fileBlob)
                            const chunked = chunkBookUnits(active.documentMeta.id, res.title, 'pdf', res.units)
                            console.log('[RAG Debug PDF]', {
                              ms: Math.round(performance.now() - t0),
                              units: res.units.length,
                              scannedPages: res.scannedPages,
                              skippedUnits: res.skippedUnits,
                              chunks: chunked.chunks.length,
                              parents: chunked.parents.length,
                              totalChars: chunked.totalChars,
                              first5: chunked.chunks.slice(0, 5),
                            })
                          }
                        }}
                        className="w-full py-2 rounded-lg text-xs font-mono text-center border border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/10 transition-colors"
                      >
                        Extract (debug)
                      </button>

                      <button
                        onClick={async () => {
                          const win = window as Window & {
                            __bunkaiActiveDoc?: { documentMeta: import('../../types').DocumentMetadata }
                          }
                          const active = win.__bunkaiActiveDoc
                          if (!active) {
                            console.warn('[RAG Debug] Open a book first.')
                            return
                          }
                          const t0 = performance.now()
                          const { ingestController } = await import('../../rag/ingest/ingestController.ts')
                          const unsub = ingestController.subscribe((snap) => {
                            if (snap.documentId === active.documentMeta.id) {
                              console.log('[RAG Prepare Progress]', snap)
                            }
                          })
                          try {
                            await ingestController.prepare(active.documentMeta.id)
                            const doc = await ingestController.getStatus(active.documentMeta.id)
                            console.log('[RAG Prepare Done]', { ms: Math.round(performance.now() - t0), doc })
                          } finally {
                            unsub()
                          }
                        }}
                        className="w-full py-2 rounded-lg text-xs font-mono text-center border border-sky-500/30 text-sky-400 hover:bg-sky-500/10 transition-colors"
                      >
                        Prepare (debug)
                      </button>

                      <button
                        onClick={async () => {
                          const win = window as Window & {
                            __bunkaiActiveDoc?: { documentMeta: import('../../types').DocumentMetadata }
                          }
                          const active = win.__bunkaiActiveDoc
                          if (!active) {
                            console.warn('[RAG Debug] Open a book first.')
                            return
                          }
                          const query = window.prompt('RAG Search (debug) query:')
                          if (!query?.trim()) return
                          const { engineClient } = await import('../../rag/engine/engineClient.ts')
                          const res = await engineClient.withEngine((eng) =>
                            eng.search({
                              query: query.trim(),
                              documentIds: [active.documentMeta.id],
                              k: 8,
                            }),
                          )
                          console.log('[RAG Search Debug]', res)
                        }}
                        className="w-full py-2 rounded-lg text-xs font-mono text-center border border-amber-500/30 text-amber-400 hover:bg-amber-500/10 transition-colors"
                      >
                        Search (debug)
                      </button>
                    </div>
                  )}

                {onReturnToLibrary && (
                  <button
                    onClick={() => {
                      onReturnToLibrary()
                      onClose()
                    }}
                    className="w-full py-2.5 rounded-lg text-xs font-medium text-center border border-white/10 hover:bg-white/5 transition-colors"
                  >
                    Close Document & Return to Library
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
      {aiSettingsOpen && (
        <Suspense fallback={null}>
          <LazyAiSettingsSheet
            isOpen={aiSettingsOpen}
            onClose={() => setAiSettingsOpen(false)}
          />
        </Suspense>
      )}
    </AnimatePresence>
  )
}
