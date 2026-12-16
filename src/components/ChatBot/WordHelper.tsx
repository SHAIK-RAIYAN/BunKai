import {
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { useTheme } from '../../context/ThemeContext'
import { askLauncherState } from '../../rag/state/askLauncherState'
import {
  queryWordHelper,
  type WordDefinitionResult,
  type WordHelperResponse,
} from '../../services/dictionaryService'
import type {
  ModelInitProgress,
  SentenceExplanationResult,
} from '../../services/localLlmService.ts'
import { DynamicNumber } from '../UI/DynamicNumber'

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

const QUICK_EXAMPLES = [
  { label: 'ephemeral', query: 'ephemeral' },
  { label: 'not insensible to the charms', query: 'He was not insensible to the charms of society.' },
  { label: 'deferred the decision', query: 'The committee deferred the decision until Friday.' },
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
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})

  const companionBarRef = useRef<HTMLDivElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const launcherRef = useRef<HTMLButtonElement | null>(null)
  const speedHudRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const activeAudioRef = useRef<HTMLAudioElement | null>(null)

  const { currentTheme } = useTheme()
  const isOled = currentTheme === 'oled'
  const isLight = currentTheme === 'light'
  const reduceMotion = useReducedMotion()

  // Focus input & silently prewarm cached local model when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 60)
      import('../../services/localLlmService.ts')
        .then((m) => m.prewarmLocalLlm())
        .catch(() => {})
    } else {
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

  // Escape & outside-click close Word Helper unobtrusively
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setIsOpen(false)
        launcherRef.current?.focus()
      }
    }
    const handlePointerDown = (e: Event) => {
      const target = e.target as Node | null
      if (!target) return
      if (panelRef.current?.contains(target)) return
      if (companionBarRef.current?.contains(target)) return
      setIsOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    document.addEventListener('pointerdown', handlePointerDown, true)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('pointerdown', handlePointerDown, true)
    }
  }, [isOpen, setIsOpen])

  // Collapse speed popover when clicking outside or pressing Escape
  useEffect(() => {
    if (!isSpeedExpanded) return
    const handlePointerDown = (e: Event) => {
      if (speedHudRef.current && !speedHudRef.current.contains(e.target as Node)) {
        setIsSpeedExpanded(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsSpeedExpanded(false)
    }
    const handleWindowBlur = () => setIsSpeedExpanded(false)

    document.addEventListener('pointerdown', handlePointerDown, true)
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

  // Cleanup on unmount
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
        .catch(() => {})
    }
  }, [])

  // Auto-scroll results only when already near bottom
  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container) return
    const dist = container.scrollHeight - container.scrollTop - container.clientHeight
    if (dist < 100 || entries.length <= 1) {
      container.scrollTop = container.scrollHeight
    }
  }, [entries, isLoading, downloadProgress])

  const fallbackSpeech = (word: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      setIsPlayingAudio(true)
      const utterance = new SpeechSynthesisUtterance(word)
      utterance.rate = 0.92
      utterance.onend = () => setIsPlayingAudio(false)
      utterance.onerror = () => setIsPlayingAudio(false)
      window.speechSynthesis.speak(utterance)
    }
  }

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

  const handleCopy = useCallback((text: string, id: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 1600)
    })
  }, [])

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
      setEntries((prev) => [
        ...prev,
        { id: `entry-${Date.now()}`, query, response },
      ])
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not look that up.'
      setEntries((prev) => [
        ...prev,
        { id: `err-${Date.now()}`, query, response: { type: 'error', message } },
      ])
    } finally {
      setIsLoading(false)
      setDownloadProgress(null)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSubmit()
    }
  }

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const surfacePanel = isOled
    ? 'bg-black/95 border-white/12 text-zinc-100 shadow-[0_20px_50px_rgba(0,0,0,0.9)]'
    : isLight
      ? 'bg-white/95 border-zinc-200 text-zinc-900 shadow-2xl'
      : 'bg-zinc-950/95 border-zinc-800 text-zinc-100 shadow-2xl'

  const headerBorder = isLight ? 'border-zinc-200/80' : 'border-white/10'
  const divider = isLight ? 'border-zinc-200/70' : 'border-white/10'

  return (
    <>
      {/* Companion Toolbar: Auto-Scroll + Ask Launcher + Dictionary Launcher */}
      <div
        ref={companionBarRef}
        className={`fixed right-4 sm:right-6 z-40 select-none flex items-center gap-2 ${
          autoScroll ? 'bottom-20 sm:bottom-16' : 'bottom-6'
        }`}
      >
        {autoScroll && (
          <div ref={speedHudRef} className="relative">
            <AnimatePresence>
              {isSpeedExpanded && (
                <motion.div
                  initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                  className={`absolute bottom-full right-0 mb-3 w-64 p-4 rounded-xl border backdrop-blur-xl ${surfacePanel}`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-medium opacity-70">Auto-Scroll Speed</span>
                    <span className="text-xs font-mono tabular-nums font-semibold">
                      <DynamicNumber value={autoScroll.speed} suffix=" px/s" />
                    </span>
                  </div>
                  <div className="mb-3">
                    <input
                      type="range"
                      min="2"
                      max="150"
                      step="1"
                      value={autoScroll.speed}
                      onChange={(e) =>
                        autoScroll.onSpeedChange(Math.max(2, Number(e.target.value)))
                      }
                      className={`w-full h-1.5 rounded-lg appearance-none cursor-pointer ${
                        isLight ? 'bg-zinc-200 accent-zinc-900' : 'bg-zinc-800 accent-white'
                      }`}
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {SPEED_PRESETS.map((preset) => {
                      const isActive = Math.abs(autoScroll.speed - preset.speed) < 5
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => autoScroll.onSpeedChange(preset.speed)}
                          className={`py-1 rounded-md text-[11px] font-medium transition-colors active:scale-[0.96] ${
                            isActive
                              ? isLight
                                ? 'bg-zinc-900 text-white'
                                : 'bg-white text-zinc-950'
                              : isLight
                                ? 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                                : 'bg-white/5 text-zinc-300 hover:bg-white/10'
                          }`}
                        >
                          {preset.label}
                        </button>
                      )
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div
              className={`flex items-center h-10 rounded-full border shadow-lg backdrop-blur-md transition-colors ${
                isOled
                  ? 'bg-black text-zinc-200 border-white/15'
                  : isLight
                    ? 'bg-white text-zinc-800 border-zinc-300'
                    : 'bg-zinc-950 text-zinc-300 border-zinc-800'
              }`}
            >
              <button
                type="button"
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
                title={autoScroll.isPlaying ? 'Pause auto-scroll' : 'Start auto-scroll'}
              >
                {autoScroll.isPlaying ? (
                  <Pause size={13} className="fill-current" />
                ) : (
                  <Play size={13} className="fill-current translate-x-0.5" />
                )}
              </button>

              <div className={`h-4 w-px ${isLight ? 'bg-zinc-200' : 'bg-white/10'}`} />

              <button
                type="button"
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
                title={`Speed: ${autoScroll.speed} px/s`}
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

        {extraLaunchers}

        <motion.button
          ref={launcherRef}
          type="button"
          onClick={() => {
            setIsOpen((prev) => !prev)
            if (!isOpen) setIsSpeedExpanded(false)
          }}
          whileTap={reduceMotion ? undefined : { scale: 0.96 }}
          className={`flex items-center justify-center h-10 w-10 rounded-full border shadow-lg backdrop-blur-md transition-colors ${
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
          aria-label={isOpen ? 'Close Dictionary' : 'Open Dictionary'}
          title="Dictionary (words & sentences)"
        >
          {isOpen ? <X size={15} /> : <BookOpen size={15} />}
        </motion.button>
      </div>

      {/* Compact Editorial Dictionary Popover */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-label="Dictionary"
            initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            className={`fixed right-0 left-0 bottom-0 sm:left-auto sm:right-6 w-full sm:w-[340px] max-h-[62dvh] sm:max-h-[420px] flex flex-col rounded-t-2xl sm:rounded-2xl border backdrop-blur-xl overflow-hidden z-50 ${
              autoScroll ? 'sm:bottom-28' : 'sm:bottom-20'
            } ${surfacePanel}`}
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            {/* Quiet Header */}
            <div className={`px-3.5 py-2.5 border-b flex items-center justify-between ${headerBorder}`}>
              <span className="text-xs font-semibold tracking-tight">Dictionary</span>
              <div className="flex items-center gap-0.5">
                {entries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setEntries([])}
                    className="p-1.5 rounded-lg opacity-55 hover:opacity-100 transition-opacity"
                    title="Clear"
                    aria-label="Clear lookups"
                  >
                    <RotateCcw size={13} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-lg opacity-55 hover:opacity-100 transition-opacity"
                  title="Close (Esc)"
                  aria-label="Close Dictionary"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div
              ref={scrollContainerRef}
              className="flex-1 px-3.5 py-3 overflow-y-auto space-y-3.5 text-xs select-text"
            >
              {entries.length === 0 && !isLoading && (
                <div className="py-3 space-y-3">
                  <p className="text-[12.5px] opacity-70 leading-relaxed">
                    Look up a word, phrase, or sentence from your book.
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_EXAMPLES.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => void handleSubmit(item.query)}
                        className={`px-2.5 py-1 rounded-full text-[11px] transition-colors active:scale-[0.97] text-left max-w-full truncate ${
                          isLight
                            ? 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                            : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {entries.map((entry, idx) => (
                <div
                  key={entry.id}
                  className={idx > 0 ? `pt-3 border-t ${divider}` : ''}
                >
                  <CompactEntry
                    entry={entry}
                    isLight={isLight}
                    copied={copiedId === entry.id}
                    isPlayingAudio={isPlayingAudio}
                    expanded={Boolean(expandedIds[entry.id])}
                    onToggleExpand={() => toggleExpand(entry.id)}
                    onPlayAudio={handlePlayAudio}
                    onCopy={(text) => handleCopy(text, entry.id)}
                  />
                </div>
              ))}

              {downloadProgress && (
                <div className="py-2 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] opacity-75">
                    <span>Setting up offline lookup</span>
                    <span className="font-mono tabular-nums">
                      {Math.round(downloadProgress.progress * 100)}%
                    </span>
                  </div>
                  <div className="w-full h-1 bg-current/10 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-[width] duration-200 ${
                        isLight ? 'bg-zinc-900' : 'bg-white'
                      }`}
                      style={{ width: `${Math.round(downloadProgress.progress * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {isLoading && !downloadProgress && (
                <div className="flex items-center gap-2 py-2 opacity-60 text-xs">
                  <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  <span>Looking up…</span>
                </div>
              )}
            </div>

            {/* Minimal Input */}
            <div className={`p-2.5 border-t ${headerBorder}`}>
              <div
                className={`relative flex items-end rounded-xl border transition-colors ${
                  isLight
                    ? 'bg-white border-zinc-300 focus-within:border-zinc-900'
                    : 'bg-black/40 border-white/15 focus-within:border-white/40'
                }`}
              >
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Word, phrase, or sentence…"
                  aria-label="Word, phrase, or sentence"
                  rows={1}
                  className="w-full py-2 pl-3 pr-9 bg-transparent resize-none outline-none text-[16px] sm:text-[13px] leading-snug max-h-24"
                />
                <button
                  type="button"
                  onClick={() => void handleSubmit()}
                  disabled={!input.trim() || isLoading}
                  className={`absolute right-1.5 bottom-1.5 p-1.5 rounded-lg transition-transform active:scale-[0.96] disabled:opacity-20 disabled:cursor-not-allowed ${
                    isLight
                      ? 'bg-zinc-900 text-white hover:bg-black'
                      : 'bg-white text-zinc-950 hover:bg-zinc-200'
                  }`}
                  aria-label="Look up"
                  title="Look up (Enter)"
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

function CompactEntry({
  entry,
  isLight,
  copied,
  isPlayingAudio,
  expanded,
  onToggleExpand,
  onPlayAudio,
  onCopy,
}: {
  entry: Entry
  isLight: boolean
  copied: boolean
  isPlayingAudio: boolean
  expanded: boolean
  onToggleExpand: () => void
  onPlayAudio: (word: string, audioUrl?: string) => void
  onCopy: (text: string) => void
}) {
  const resp = entry.response

  if (resp.type === 'out-of-scope' || resp.type === 'webgpu-unavailable' || resp.type === 'error') {
    return <p className="text-[12.5px] opacity-75 leading-relaxed">{resp.message}</p>
  }

  if (resp.type === 'word-definition') {
    const data = resp.data as WordDefinitionResult
    const allItems = data.meanings.flatMap((m) =>
      m.definitions.slice(0, 2).map((d) => ({
        pos: m.partOfSpeech,
        definition: d.definition,
      })),
    )
    const visible = expanded ? allItems : allItems.slice(0, 2)
    const hasMore = allItems.length > 2
    const copyText = `${data.word}${data.phonetic ? ` (${data.phonetic})` : ''}: ${allItems
      .slice(0, 2)
      .map((i) => `${i.pos} — ${i.definition}`)
      .join(' ')}`

    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 min-w-0">
            <h4 className="text-[15px] font-serif font-semibold capitalize truncate">
              {data.word}
            </h4>
            {data.phonetic && (
              <span className="text-[11px] font-mono opacity-50 shrink-0">
                {data.phonetic}
              </span>
            )}
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => onPlayAudio(data.word, data.audioUrl)}
              disabled={isPlayingAudio}
              className="p-1.5 rounded-lg opacity-55 hover:opacity-100 transition-opacity"
              aria-label="Pronounce word"
              title="Pronounce"
            >
              <Volume2 size={13} className={isPlayingAudio ? 'animate-pulse' : ''} />
            </button>
            <button
              type="button"
              onClick={() => onCopy(copyText)}
              className="p-1.5 rounded-lg opacity-55 hover:opacity-100 transition-opacity"
              aria-label="Copy definition"
              title="Copy"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
            </button>
          </div>
        </div>

        <ul className="space-y-1.5">
          {visible.map((item, i) => (
            <li key={i} className="text-[13px] leading-relaxed">
              <span className={`italic mr-1.5 ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                {item.pos}
              </span>
              <span className="opacity-90">{item.definition}</span>
            </li>
          ))}
        </ul>

        {hasMore && (
          <button
            type="button"
            onClick={onToggleExpand}
            className="inline-flex items-center gap-1 text-[11px] opacity-55 hover:opacity-90 pt-0.5"
          >
            <span>{expanded ? 'Show less' : `${allItems.length - 2} more meaning${allItems.length - 2 === 1 ? '' : 's'}`}</span>
            <ChevronDown size={11} className={expanded ? 'rotate-180' : ''} />
          </button>
        )}
      </div>
    )
  }

  if (resp.type === 'sentence-explanation') {
    const data = resp.data as SentenceExplanationResult
    const copyText = data.targetWord
      ? `${data.targetWord}: ${data.simplifiedMeaning}`
      : data.simplifiedMeaning
    const hasDetails =
      Boolean(data.contextualNuance) ||
      Boolean(data.keyVocabulary && data.keyVocabulary.length > 0)

    return (
      <div className="space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {data.targetWord ? (
              <span className="text-[13px] font-serif font-semibold">
                {data.targetWord}
              </span>
            ) : (
              <p className="text-[12px] opacity-55 line-clamp-2 font-serif italic">
                “{entry.query}”
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onCopy(copyText)}
            className="p-1 rounded-lg opacity-55 hover:opacity-100 shrink-0"
            aria-label="Copy explanation"
            title="Copy"
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
          </button>
        </div>

        <p className="text-[13px] leading-relaxed opacity-95">
          {data.simplifiedMeaning}
        </p>

        {hasDetails && (
          <div>
            <button
              type="button"
              onClick={onToggleExpand}
              className="inline-flex items-center gap-1 text-[11px] opacity-55 hover:opacity-90"
            >
              <span>{expanded ? 'Hide notes' : 'More context'}</span>
              <ChevronDown size={11} className={expanded ? 'rotate-180' : ''} />
            </button>
            {expanded && (
              <div className="mt-1.5 space-y-1 text-[12px] opacity-75 leading-relaxed">
                {data.contextualNuance && <p className="italic">{data.contextualNuance}</p>}
                {data.keyVocabulary?.map((v, i) => (
                  <p key={i}>
                    <span className="font-medium opacity-100">{v.word}:</span> {v.meaning}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  return null
}
