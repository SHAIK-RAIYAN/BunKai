import {
  ArrowUp,
  BookOpen,
  Check,
  ChevronUp,
  Copy,
  Pause,
  Play,
  RotateCcw,
  Search,
  Volume2,
  X,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useTheme } from '../../context/ThemeContext'
import { askLauncherState } from '../../rag/state/askLauncherState'
import { DynamicNumber } from '../UI/DynamicNumber'
import {
  queryWordHelper,
  type WordDefinitionResult,
  type WordHelperResponse,
} from '../../services/dictionaryService'
import type {
  ModelInitProgress,
  SentenceExplanationResult,
} from '../../services/localLlmService.ts'

export interface AutoScrollControlProps {
  isPlaying: boolean
  speed: number
  onToggle: () => void
  onSpeedChange: (speed: number) => void
}

export interface WordHelperProps {
  autoScroll?: AutoScrollControlProps
  extraLaunchers?: ReactNode
}

interface Entry {
  id: string
  query: string
  response: WordHelperResponse
}

const SAMPLE_SUGGESTIONS = [
  { label: 'Ephemeral', query: 'ephemeral' },
  { label: 'Deferred the decision', query: 'The committee deferred the decision until Friday.' },
  { label: 'Insensible to the charms', query: 'He was not insensible to the charms of society.' },
]

const SPEED_PRESETS = [
  { label: 'Slow', speed: 10 },
  { label: 'Normal', speed: 35 },
  { label: 'Brisk', speed: 70 },
  { label: 'Fast', speed: 110 },
]

export function WordHelper({ autoScroll, extraLaunchers }: WordHelperProps = {}) {
  const launcherSnap = useSyncExternalStore(
    askLauncherState.subscribe,
    askLauncherState.getSnapshot,
    askLauncherState.getSnapshot,
  )
  const isOpen = launcherSnap.wordHelperOpen
  const setIsOpen = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    const resolved =
      typeof next === 'function'
        ? next(askLauncherState.getSnapshot().wordHelperOpen)
        : next
    askLauncherState.setWordHelperOpen(resolved)
  }, [])
  const [isSpeedExpanded, setIsSpeedExpanded] = useState(false)
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [downloadProgress, setDownloadProgress] = useState<ModelInitProgress | null>(null)
  const [entries, setEntries] = useState<Entry[]>([])
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [isPlayingAudio, setIsPlayingAudio] = useState(false)

  const launcherRef = useRef<HTMLButtonElement | null>(null)
  const speedHudRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const activeAudioRef = useRef<HTMLAudioElement | null>(null)

  const { currentTheme } = useTheme()
  const isOled = currentTheme === 'oled'
  const isLight = currentTheme === 'light'

  // Focus management + pre-warm cached WebLLM engine when panel opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 80)
      import('../../services/localLlmService.ts')
        .then((m) => m.prewarmLocalLlm())
        .catch(() => {})
    } else {
      launcherRef.current?.focus()
      // Stop any active audio when closed
      if (activeAudioRef.current) {
        activeAudioRef.current.pause()
        activeAudioRef.current = null
        setIsPlayingAudio(false)
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [isOpen])

  // Escape key closes panel
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        e.preventDefault()
        setIsOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, setIsOpen])

  // Collapse speed popover when clicking anywhere outside or pressing Escape
  useEffect(() => {
    if (!isSpeedExpanded) return

    const handlePointerDown = (e: Event) => {
      if (speedHudRef.current && !speedHudRef.current.contains(e.target as Node)) {
        setIsSpeedExpanded(false)
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSpeedExpanded(false)
      }
    }

    const handleWindowBlur = () => {
      setIsSpeedExpanded(false)
    }

    document.addEventListener('pointerdown', handlePointerDown, true)
    document.addEventListener('mousedown', handlePointerDown, true)
    document.addEventListener('touchstart', handlePointerDown, true)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('blur', handleWindowBlur)

    const iframes = document.querySelectorAll('iframe')
    iframes.forEach((iframe) => {
      try {
        iframe.contentDocument?.addEventListener('pointerdown', handlePointerDown, true)
      } catch {
        // Ignore cross-origin
      }
    })

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true)
      document.removeEventListener('mousedown', handlePointerDown, true)
      document.removeEventListener('touchstart', handlePointerDown, true)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('blur', handleWindowBlur)
      iframes.forEach((iframe) => {
        try {
          iframe.contentDocument?.removeEventListener('pointerdown', handlePointerDown, true)
        } catch {
          // Ignore
        }
      })
    }
  }, [isSpeedExpanded])

  // Clean up audio on unmount
  useEffect(() => {
    return () => {
      if (activeAudioRef.current) {
        activeAudioRef.current.pause()
        activeAudioRef.current = null
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
      import('../../services/localLlmService.ts')
        .then((m) => m.interruptLocalLlm())
        .catch(() => { })
    }
  }, [])

  // Auto-scroll to bottom of entries only if already near bottom
  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container) return
    const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 120
    if (isNearBottom || entries.length <= 1) {
      container.scrollTop = container.scrollHeight
    }
  }, [entries, isLoading, downloadProgress])

  // Audio pronunciation playback
  const handlePlayAudio = useCallback((word: string, audioUrl?: string) => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause()
      activeAudioRef.current = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }

    if (audioUrl) {
      setIsPlayingAudio(true)
      const audio = new Audio(audioUrl)
      activeAudioRef.current = audio
      audio.onended = () => setIsPlayingAudio(false)
      audio.onerror = () => {
        setIsPlayingAudio(false)
        activeAudioRef.current = null
        fallbackSpeech(word)
      }
      audio.play().catch(() => {
        setIsPlayingAudio(false)
        fallbackSpeech(word)
      })
    } else {
      fallbackSpeech(word)
    }
  }, [])

  const fallbackSpeech = (word: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      setIsPlayingAudio(true)
      const utterance = new SpeechSynthesisUtterance(word)
      utterance.rate = 0.9
      utterance.onend = () => setIsPlayingAudio(false)
      utterance.onerror = () => setIsPlayingAudio(false)
      window.speechSynthesis.speak(utterance)
    }
  }

  // Copy helper
  const handleCopy = useCallback((text: string, id: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        setCopiedId(id)
        setTimeout(() => setCopiedId(null), 1800)
      })
    }
  }, [])

  // Submit query
  const handleSubmit = async (overrideText?: string) => {
    const query = (overrideText || input).trim()
    if (!query || isLoading) return

    setInput('')
    setIsLoading(true)
    setDownloadProgress(null)

    try {
      const response = await queryWordHelper(query, (progress) => {
        setDownloadProgress(progress)
      })

      const newEntry: Entry = {
        id: `entry-${Date.now()}`,
        query,
        response,
      }
      setEntries((prev) => [...prev, newEntry])
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not complete lookup.'
      const errorEntry: Entry = {
        id: `err-${Date.now()}`,
        query,
        response: { type: 'error', message },
      }
      setEntries((prev) => [...prev, errorEntry])
    } finally {
      setIsLoading(false)
      setDownloadProgress(null)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  return (
    <>
      {/* Floating Bottom Toolbar: Auto-Scroll Pill and Word Helper Launcher Side by Side */}
      <div
        className={`fixed right-4 sm:right-6 z-40 select-none flex items-center gap-2 ${
          autoScroll ? 'bottom-20 sm:bottom-16' : 'bottom-6'
        }`}
      >
        {autoScroll && (
          <div ref={speedHudRef} className="relative">
            {/* Speed Configuration Popover */}
            <AnimatePresence>
              {isSpeedExpanded && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.95 }}
                  transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                  className={`absolute bottom-full right-0 mb-3 w-64 p-4 rounded-xl border backdrop-blur-xl shadow-2xl ${
                    isOled
                      ? 'bg-black/95 border-white/15 text-zinc-100 shadow-[0_20px_50px_rgba(0,0,0,0.9)]'
                      : isLight
                        ? 'bg-white/95 border-zinc-200 text-zinc-900 shadow-xl'
                        : 'bg-zinc-950/95 border-zinc-800 text-zinc-100 shadow-2xl'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-medium tracking-wide opacity-70">
                      Auto-Scroll Speed
                    </span>
                    <span className="text-xs font-mono tabular-nums font-semibold">
                      <DynamicNumber value={autoScroll.speed} suffix=" px/s" />
                    </span>
                  </div>

                  {/* Slider: min 2px/s up to 150px/s */}
                  <div className="mb-3.5">
                    <input
                      type="range"
                      min="2"
                      max="150"
                      step="1"
                      value={autoScroll.speed}
                      onChange={(e) =>
                        autoScroll.onSpeedChange(Math.max(2, Number(e.target.value)))
                      }
                      className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-zinc-200 dark:bg-zinc-700 accent-zinc-900 dark:accent-white"
                      aria-label="Adjust auto-scroll speed"
                    />
                    <div className="flex justify-between items-center mt-1 text-[10px] font-mono opacity-50">
                      <span>2 px/s</span>
                      <span>150 px/s</span>
                    </div>
                  </div>

                  {/* Speed Presets */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {SPEED_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        onClick={() => autoScroll.onSpeedChange(preset.speed)}
                        className={`py-1 rounded text-[11px] font-medium transition-transform active:scale-[0.97] transition-colors ${
                          autoScroll.speed === preset.speed
                            ? isLight
                              ? 'bg-zinc-900 text-white'
                              : 'bg-white/20 text-white'
                            : isLight
                              ? 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                              : 'bg-white/5 text-zinc-300 hover:bg-white/10'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Small Compact Auto-Scroll Pill */}
            <div
              className={`flex items-center h-10 rounded-full border shadow-lg backdrop-blur-md transition-colors ${
                isOled
                  ? 'bg-black text-zinc-200 border-white/15'
                  : isLight
                    ? 'bg-white text-zinc-800 border-zinc-300'
                    : 'bg-zinc-950 text-zinc-300 border-zinc-800'
              }`}
            >
              {/* Play / Pause Toggle Button without 'Auto' text */}
              <button
                onClick={autoScroll.onToggle}
                className={`flex items-center gap-1.5 pl-3 pr-2 h-full rounded-l-full text-xs font-medium transition-colors ${
                  autoScroll.isPlaying
                    ? 'text-emerald-500 dark:text-emerald-400'
                    : isLight
                      ? 'text-zinc-700 hover:text-black'
                      : 'text-zinc-300 hover:text-white'
                }`}
                aria-label={
                  autoScroll.isPlaying ? 'Pause automatic scrolling' : 'Start automatic scrolling'
                }
                title={
                  autoScroll.isPlaying ? 'Pause auto-scroll' : 'Start auto-scroll'
                }
              >
                

                {/* Subtle Play / Pause icon */}
                {autoScroll.isPlaying ? (
                  <Pause size={13} className="fill-current" />
                ) : (
                  <Play size={13} className="fill-current translate-x-0.5" />
                )}
              </button>

              {/* Vertical subtle divider */}
              <div
                className={`h-4 w-px ${
                  isLight ? 'bg-zinc-200' : 'bg-white/10'
                }`}
              />

              {/* Small Up Arrow for popup of speed setting */}
              <button
                onClick={() => {
                  setIsSpeedExpanded((prev) => !prev)
                  if (!isSpeedExpanded) setIsOpen(false)
                }}
                className={`flex items-center justify-center pl-1.5 pr-2.5 h-full rounded-r-full text-xs transition-colors opacity-70 hover:opacity-100 ${
                  isSpeedExpanded
                    ? isLight
                      ? 'bg-zinc-100 opacity-100'
                      : 'bg-white/15 opacity-100'
                    : isLight
                      ? 'hover:bg-zinc-100'
                      : 'hover:bg-white/10'
                }`}
                aria-label="Auto-scroll speed settings"
                title={`Speed: ${autoScroll.speed} px/s (Click to adjust)`}
              >
                <ChevronUp
                  size={14}
                  className={`transition-transform duration-200 ${
                    isSpeedExpanded ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>
          </div>
        )}

        {/* Extra Launchers (e.g., Ask) between Auto-Scroll and Word Helper */}
        {extraLaunchers}

        {/* Word Helper Launcher Button (Side by side with scroll button) */}
        <motion.button
          ref={launcherRef}
          onClick={() => {
            setIsOpen((prev) => !prev)
            if (!isOpen) setIsSpeedExpanded(false)
          }}
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          className={`flex items-center justify-center h-10 w-10 rounded-full border shadow-lg backdrop-blur-md transition-colors text-xs font-medium ${
            isOpen
              ? isLight
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white text-zinc-950 border-white'
              : isOled
                ? 'bg-black text-zinc-200 border-white/15 hover:border-white/35 hover:text-white'
                : isLight
                  ? 'bg-white text-zinc-800 border-zinc-300 hover:border-zinc-400 hover:text-black'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-zinc-700 hover:text-white'
          }`}
          aria-label={isOpen ? 'Close Word Helper' : 'Open Word Helper (Dictionary)'}
          title="Word Helper (Dictionary & Reading Clarification)"
        >
          {isOpen ? (
            <X size={15} />
          ) : (
            <BookOpen size={15} />
          )}
        </motion.button>
      </div>

      {/* Floating Editorial Dictionary Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            className={`fixed sm:right-6 bottom-0 right-0 left-0 sm:left-auto w-full sm:w-[380px] h-[520px] max-h-[85vh] flex flex-col rounded-t-2xl sm:rounded-2xl border shadow-2xl backdrop-blur-xl overflow-hidden z-50 ${
              autoScroll ? 'sm:bottom-28' : 'sm:bottom-20'
            } ${isOled
              ? 'bg-black/95 border-white/15 text-zinc-100'
              : isLight
                ? 'bg-white/95 border-zinc-200 text-zinc-900'
                : 'bg-zinc-950/95 border-zinc-800 text-zinc-100'
              }`}
          >
            {/* Minimal Editorial Header */}
            <div
              className={`px-4 py-3 border-b flex items-center justify-between transition-colors ${isLight ? 'border-zinc-150 bg-zinc-50/50' : 'border-white/10 bg-white/[0.02]'
                }`}
            >
              <div className="flex items-center">
                <BookOpen size={15}  />
              </div>

              <div className="flex items-center gap-1">
                {entries.length > 0 && (
                  <button
                    onClick={() => setEntries([])}
                    className="p-1.5 rounded opacity-50 hover:opacity-100 transition-opacity"
                    title="Clear entries"
                    aria-label="Clear entries"
                  >
                    <RotateCcw size={13} />
                  </button>
                )}
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded opacity-50 hover:opacity-100 transition-opacity"
                  title="Close (Esc)"
                  aria-label="Close Word Helper"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Scrollable Dictionary Content */}
            <div
              ref={scrollContainerRef}
              className="flex-1 p-4 overflow-y-auto space-y-4 text-xs select-text"
            >
              {/* Initial State */}
              {entries.length === 0 && !isLoading && (
                <div className="h-full flex flex-col justify-center items-center text-center px-2 py-4">
                  <p className="text-xs opacity-70 mb-4 max-w-xs font-serif leading-relaxed">
                    Look up words, idioms, or sentences from your reading.
                  </p>

                  <div className="w-full space-y-1.5 text-left">
                    <span className="text-[10px] font-mono uppercase tracking-wider opacity-40 px-1">
                      Examples
                    </span>
                    {SAMPLE_SUGGESTIONS.map((item, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleSubmit(item.query)}
                        className={`w-full px-3 py-2 rounded-lg text-left border transition-all text-xs flex items-center justify-between group active:scale-[0.99] ${isLight
                          ? 'bg-zinc-50 border-zinc-200 hover:bg-zinc-100 hover:border-zinc-300'
                          : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.07] hover:border-white/20'
                          }`}
                      >
                        <span className="truncate opacity-85">{item.label}</span>
                        <Search
                          size={11}
                          className="opacity-30 group-hover:opacity-70 transition-opacity ml-2 shrink-0"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Entries Flow */}
              {entries.map((entry) => (
                <div key={entry.id} className="space-y-2">
                  {/* User query indicator (minimal line) */}
                  <div className="text-[11px] font-mono opacity-50 border-b pb-1 border-current/10">
                    Query: <span className="font-sans font-medium opacity-100">{entry.query}</span>
                  </div>

                  {/* Render Response */}
                  {renderDictionaryResponse(
                    entry,
                    isLight,
                    copiedId,
                    isPlayingAudio,
                    handlePlayAudio,
                    handleCopy
                  )}
                </div>
              ))}

              {/* Model Download & Initialization Progress State */}
              {downloadProgress && (
                <div
                  className={`p-3.5 rounded-xl border space-y-2.5 ${isLight
                    ? 'bg-zinc-50 border-zinc-200'
                    : 'bg-white/[0.04] border-white/10'
                    }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">Initializing Local AI</span>
                    <span className="font-mono text-[11px] tabular-nums opacity-70">
                      {Math.round(downloadProgress.progress * 100)}%
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-1.5 bg-current/10 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${isLight ? 'bg-zinc-900' : 'bg-white'
                        }`}
                      style={{ width: `${Math.round(downloadProgress.progress * 100)}%` }}
                    />
                  </div>

                  <p className="text-[11px] opacity-60 leading-relaxed">
                    {downloadProgress.text || 'Loading model weights into browser cache...'}
                  </p>
                  <p className="text-[10px] opacity-40 font-mono">
                    Initial download happens once. Subsequent reads run offline from cache.
                  </p>
                </div>
              )}

              {/* Loading Spinner for Dictionary Lookups */}
              {isLoading && !downloadProgress && (
                <div className="flex items-center gap-2 p-3 opacity-60 font-mono text-xs">
                  <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  <span>Looking up definition...</span>
                </div>
              )}
            </div>

            {/* Input Form Footer */}
            <div
              className={`p-3 border-t transition-colors ${isLight ? 'border-zinc-150 bg-zinc-50/50' : 'border-white/10 bg-white/[0.02]'
                }`}
            >
              <div
                className={`relative flex items-center rounded-xl border transition-all ${isLight
                  ? 'bg-white border-zinc-300 focus-within:border-zinc-900'
                  : 'bg-black/50 border-white/15 focus-within:border-white/40'
                  }`}
              >
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Type a word or paste a sentence..."
                  rows={1}
                  className="w-full py-2.5 pl-3 pr-9 bg-transparent resize-none outline-none text-xs leading-relaxed max-h-20"
                  style={{ minHeight: '36px' }}
                />
                <button
                  onClick={() => handleSubmit()}
                  disabled={!input.trim() || isLoading}
                  className={`absolute right-1.5 p-1.5 rounded-lg transition-all disabled:opacity-20 disabled:cursor-not-allowed ${isLight
                    ? 'bg-zinc-900 text-white hover:bg-black'
                    : 'bg-white text-zinc-950 hover:bg-zinc-200'
                    }`}
                  aria-label="Search"
                  title="Submit (Enter)"
                >
                  <ArrowUp size={13} />
                </button>
              </div>

            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

function renderDictionaryResponse(
  entry: Entry,
  isLight: boolean,
  copiedId: string | null,
  isPlayingAudio: boolean,
  onPlayAudio: (word: string, audioUrl?: string) => void,
  onCopy: (text: string, id: string) => void
) {
  const resp = entry.response

  // 1. Out of Scope Notice
  if (resp.type === 'out-of-scope') {
    return (
      <div
        className={`p-3 rounded-lg border text-xs leading-relaxed ${isLight
          ? 'bg-zinc-50 border-zinc-200 text-zinc-700'
          : 'bg-white/[0.03] border-white/10 text-zinc-300'
          }`}
      >
        <span className="font-medium block mb-1">Scope note</span>
        <p className="opacity-90">{resp.message}</p>
      </div>
    )
  }

  // 2. WebGPU Unavailable on Device
  if (resp.type === 'webgpu-unavailable') {
    return (
      <div
        className={`p-3 rounded-lg border text-xs leading-relaxed ${isLight
          ? 'bg-zinc-50 border-zinc-200 text-zinc-700'
          : 'bg-white/[0.03] border-white/10 text-zinc-300'
          }`}
      >
        <span className="font-medium block mb-1">WebGPU Required for Sentences</span>
        <p className="opacity-90">{resp.message}</p>
      </div>
    )
  }

  // 3. Error
  if (resp.type === 'error') {
    return (
      <div
        className={`p-3 rounded-lg border text-xs leading-relaxed ${isLight
          ? 'bg-zinc-50 border-zinc-200 text-zinc-700'
          : 'bg-white/[0.03] border-white/10 text-zinc-300'
          }`}
      >
        <p className="opacity-90">{resp.message}</p>
      </div>
    )
  }

  // 4. Word Definition View
  if (resp.type === 'word-definition') {
    const data = resp.data as WordDefinitionResult
    const copyText = `${data.word}${data.phonetic ? ` [${data.phonetic}]` : ''}: ${data.meanings
      .map((m) => `(${m.partOfSpeech}) ${m.definitions.map((d) => d.definition).join(' ')}`)
      .join('; ')}`

    return (
      <div
        className={`p-3.5 rounded-xl border space-y-2.5 ${isLight
          ? 'bg-white border-zinc-200 shadow-xs'
          : 'bg-white/[0.03] border-white/10 shadow-sm'
          }`}
      >
        <div className="flex items-start justify-between border-b pb-2 border-inherit">
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-serif font-bold tracking-tight capitalize">
                {data.word}
              </h4>
              {data.phonetic && (
                <span className="font-mono text-xs opacity-50">/{data.phonetic}/</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => onPlayAudio(data.word, data.audioUrl)}
              disabled={isPlayingAudio}
              className="p-1 rounded opacity-60 hover:opacity-100 transition-opacity"
              title="Pronounce word"
              aria-label="Pronounce word"
            >
              <Volume2 size={13} className={isPlayingAudio ? 'animate-pulse' : ''} />
            </button>
            <button
              onClick={() => onCopy(copyText, entry.id)}
              className="p-1 rounded opacity-60 hover:opacity-100 transition-opacity"
              title="Copy definition"
              aria-label="Copy definition"
            >
              {copiedId === entry.id ? <Check size={13} /> : <Copy size={13} />}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {data.meanings.map((meaning, mIdx) => (
            <div key={mIdx} className="space-y-1">
              <span className="text-[10px] font-mono uppercase tracking-wider opacity-60 block">
                {meaning.partOfSpeech}
              </span>
              <ul className="space-y-1 pl-1 list-none">
                {meaning.definitions.map((def, dIdx) => (
                  <li key={dIdx} className="leading-relaxed">
                    <span className="opacity-90">{def.definition}</span>
                    {def.example && (
                      <p className="mt-0.5 text-[11px] italic opacity-60">
                        “{def.example}”
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    )
  }

  // 5. Sentence / Context Explanation View
  if (resp.type === 'sentence-explanation') {
    const data = resp.data as SentenceExplanationResult
    const copyText = `${data.targetWord ? `[${data.targetWord}] ` : ''}${data.simplifiedMeaning}`

    return (
      <div
        className={`p-3.5 rounded-xl border space-y-2.5 ${isLight
          ? 'bg-white border-zinc-200 shadow-xs'
          : 'bg-white/[0.03] border-white/10 shadow-sm'
          }`}
      >
        <div className="flex items-start justify-between border-b pb-2 border-inherit">
          <span className="text-[10px] font-mono uppercase tracking-wider opacity-50">
            {data.targetWord ? `Meaning of “${data.targetWord}”` : 'Plain Meaning'}
          </span>
          <button
            onClick={() => onCopy(copyText, entry.id)}
            className="p-1 rounded opacity-60 hover:opacity-100 transition-opacity"
            title="Copy explanation"
            aria-label="Copy explanation"
          >
            {copiedId === entry.id ? <Check size={13} /> : <Copy size={13} />}
          </button>
        </div>

        <div className="space-y-1">
          <p className="text-xs leading-relaxed font-medium opacity-95">
            {data.simplifiedMeaning}
          </p>
          {data.contextualNuance && (
            <p className="text-[11px] opacity-60 leading-relaxed italic">
              {data.contextualNuance}
            </p>
          )}
        </div>

        {data.keyVocabulary && data.keyVocabulary.length > 0 && (
          <div className="pt-2 border-t border-inherit space-y-1">
            <span className="text-[10px] font-mono uppercase tracking-wider opacity-40">
              Unfamiliar Vocabulary
            </span>
            <div className="space-y-0.5">
              {data.keyVocabulary.map((vocab, vIdx) => (
                <div key={vIdx} className="text-[11px] leading-relaxed">
                  <span className="font-semibold">{vocab.word}: </span>
                  <span className="opacity-80">{vocab.meaning}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    )
  }

  return null
}
