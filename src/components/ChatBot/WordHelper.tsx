import { useState, useRef, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import {
  Volume2,
  Copy,
  Check,
  RotateCcw,
  X,
  Send,
  BookOpen,
  Sparkles,
  Search,
  BookA,
} from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'
import {
  queryWordHelper,
  type WordHelperResponse,
  type WordDefinitionResult,
  type SentenceExplanationResult,
} from '../../services/dictionaryService'

interface Message {
  id: string
  sender: 'user' | 'assistant'
  text: string
  response?: WordHelperResponse
  timestamp: number
}

const STARTER_CHIPS = [
  { label: 'Ephemeral', query: 'ephemeral' },
  { label: 'Solipsism', query: 'solipsism' },
  { label: 'Deferred the decision', query: 'The committee deferred the decision until Friday' },
  { label: 'Not insensible to', query: 'He was not insensible to the charms of society' },
]

export function WordHelper() {
  const [isOpen, setIsOpen] = useState(false)
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [isPlayingAudio, setIsPlayingAudio] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])

  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const scrollAreaRef = useRef<HTMLDivElement | null>(null)
  const { currentTheme } = useTheme()

  const isOled = currentTheme === 'oled'
  const isLight = currentTheme === 'light'

  // Auto-scroll to bottom of messages
  useEffect(() => {
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight
    }
  }, [messages, isLoading])

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100)
    }
  }, [isOpen])

  // Escape key closes helper
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        e.preventDefault()
        setIsOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen])

  // Audio pronunciation
  const handlePlayPronunciation = useCallback((word: string, audioUrl?: string) => {
    if (audioUrl) {
      setIsPlayingAudio(true)
      const audio = new Audio(audioUrl)
      audio.onended = () => setIsPlayingAudio(false)
      audio.onerror = () => {
        setIsPlayingAudio(false)
        fallbackSpeechSynthesis(word)
      }
      audio.play().catch(() => fallbackSpeechSynthesis(word))
    } else {
      fallbackSpeechSynthesis(word)
    }
  }, [])

  const fallbackSpeechSynthesis = (word: string) => {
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
  const handleCopy = useCallback((textToCopy: string, id: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(textToCopy).then(() => {
        setCopiedId(id)
        setTimeout(() => setCopiedId(null), 2000)
      })
    }
  }, [])

  // Send Query
  const handleSend = async (customQuery?: string) => {
    const queryToSend = (customQuery || input).trim()
    if (!queryToSend || isLoading) return

    const userMessage: Message = {
      id: `msg-${Date.now()}`,
      sender: 'user',
      text: queryToSend,
      timestamp: Date.now(),
    }

    setMessages((prev) => [...prev, userMessage])
    setInput('')
    setIsLoading(true)

    try {
      const response = await queryWordHelper(queryToSend)
      const assistantMessage: Message = {
        id: `asst-${Date.now()}`,
        sender: 'assistant',
        text: '',
        response,
        timestamp: Date.now(),
      }
      setMessages((prev) => [...prev, assistantMessage])
    } catch {
      const errorMessage: Message = {
        id: `err-${Date.now()}`,
        sender: 'assistant',
        text: '',
        response: {
          type: 'error',
          message: 'An unexpected error occurred while searching. Please try again.',
        },
        timestamp: Date.now(),
      }
      setMessages((prev) => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleClearHistory = () => {
    setMessages([])
    setInput('')
  }

  return (
    <>
      {/* Floating Bottom-Right Launcher Button */}
      <div className="fixed bottom-6 right-6 z-40 select-none">
        <motion.button
          onClick={() => setIsOpen((prev) => !prev)}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
          className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-full border shadow-xl backdrop-blur-xl transition-all ${
            isOpen
              ? isLight
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white text-zinc-950 border-white'
              : isOled
                ? 'bg-black/95 text-white border-white/20 hover:border-white/40 shadow-black'
                : isLight
                  ? 'bg-white/95 text-zinc-900 border-zinc-200 hover:border-zinc-300 shadow-zinc-200/50'
                  : 'bg-zinc-900/95 text-white border-white/10 hover:border-white/25 shadow-black'
          }`}
          aria-label={isOpen ? 'Close Word Helper' : 'Open BunKai Word Helper'}
          title="BunKai Word Helper (Dictionary & Sentence Clarifier)"
        >
          {isOpen ? (
            <X size={18} />
          ) : (
            <>
              <div className="relative flex items-center justify-center">
                <BookA size={18} className="opacity-90" />
                <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
              </div>
              <span className="text-xs font-medium tracking-tight pr-1">Word Helper</span>
            </>
          )}
        </motion.button>
      </div>

      {/* Floating Assistant Card */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className={`fixed bottom-20 right-6 z-50 w-[420px] max-w-[calc(100vw-2rem)] h-[580px] max-h-[82vh] flex flex-col rounded-2xl border shadow-2xl backdrop-blur-2xl overflow-hidden ${
              isOled
                ? 'bg-black/95 border-white/15 text-white shadow-black'
                : isLight
                  ? 'bg-white/95 border-zinc-200 text-zinc-950 shadow-xl'
                  : 'bg-zinc-900/95 border-white/10 text-white shadow-2xl'
            }`}
          >
            {/* Header */}
            <div
              className={`p-4 border-b flex items-center justify-between transition-colors ${
                isLight ? 'border-zinc-100 bg-zinc-50/50' : 'border-white/10 bg-white/[0.02]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={`p-2 rounded-lg border ${
                    isLight ? 'bg-white border-zinc-200' : 'bg-white/5 border-white/10'
                  }`}
                >
                  <BookOpen size={16} className="opacity-80" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold tracking-tight font-serif">Word Helper</h3>
                    <span
                      className={`text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-full ${
                        isLight ? 'bg-zinc-100 text-zinc-600' : 'bg-white/10 text-white/70'
                      }`}
                    >
                      Lexicon
                    </span>
                  </div>
                  <p className="text-[11px] opacity-60">Definitions & Contextual Meaning</p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {messages.length > 0 && (
                  <button
                    onClick={handleClearHistory}
                    className="p-1.5 rounded-lg opacity-60 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                    title="Clear history"
                    aria-label="Clear chat history"
                  >
                    <RotateCcw size={14} />
                  </button>
                )}
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-lg opacity-60 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                  title="Close (Esc)"
                  aria-label="Close assistant"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Scrollable Chat Area */}
            <div
              ref={scrollAreaRef}
              className="flex-1 p-4 overflow-y-auto space-y-4 text-xs select-text"
            >
              {/* Welcome Screen when Empty */}
              {messages.length === 0 && (
                <div className="h-full flex flex-col justify-center items-center text-center p-4">
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-3 border ${
                      isLight ? 'bg-zinc-100 border-zinc-200' : 'bg-white/5 border-white/10'
                    }`}
                  >
                    <Sparkles size={22} className="opacity-80" />
                  </div>
                  <h4 className="text-sm font-semibold tracking-tight mb-1">
                    Understand what you read
                  </h4>
                  <p className="text-xs opacity-60 max-w-xs mb-5">
                    Enter any unfamiliar word, idiom, or full sentence. BunKai explains the meaning
                    without distractions.
                  </p>

                  {/* Suggestion Chips */}
                  <div className="w-full flex flex-col gap-1.5 text-left">
                    <span className="text-[10px] font-mono uppercase tracking-wider opacity-40 px-1">
                      Quick Examples
                    </span>
                    {STARTER_CHIPS.map((chip, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleSend(chip.query)}
                        className={`w-full px-3 py-2 rounded-xl text-left border transition-all text-xs flex items-center justify-between group active:scale-[0.99] ${
                          isLight
                            ? 'bg-zinc-50 border-zinc-200/80 hover:bg-zinc-100 hover:border-zinc-300'
                            : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.08] hover:border-white/20'
                        }`}
                      >
                        <span className="truncate opacity-90">{chip.label}</span>
                        <Search
                          size={12}
                          className="opacity-40 group-hover:opacity-80 transition-opacity ml-2 shrink-0"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Messages Flow */}
              {messages.map((msg) => (
                <div key={msg.id} className="space-y-2">
                  {msg.sender === 'user' ? (
                    <div className="flex justify-end">
                      <div
                        className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-xs ${
                          isLight
                            ? 'bg-zinc-900 text-white rounded-br-xs'
                            : 'bg-white/20 text-white rounded-br-xs'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-start">
                      <div className="w-full space-y-2">
                        {renderAssistantResponse(
                          msg,
                          isLight,
                          copiedId,
                          isPlayingAudio,
                          handlePlayPronunciation,
                          handleCopy
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {/* Loading Indicator */}
              {isLoading && (
                <div className="flex items-center gap-2 p-3 rounded-xl border border-white/5 bg-white/[0.02]">
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin opacity-50" />
                  <span className="text-xs opacity-60 font-mono">Consulting reading lexicon...</span>
                </div>
              )}
            </div>

            {/* Input Footer */}
            <div
              className={`p-3 border-t transition-colors ${
                isLight ? 'border-zinc-100 bg-zinc-50/50' : 'border-white/10 bg-white/[0.02]'
              }`}
            >
              <div
                className={`relative flex items-end rounded-xl border transition-all ${
                  isLight
                    ? 'bg-white border-zinc-200 focus-within:border-zinc-400'
                    : 'bg-black/50 border-white/15 focus-within:border-white/35'
                }`}
              >
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Type a word or paste a sentence..."
                  rows={1}
                  className="w-full py-2.5 pl-3.5 pr-10 bg-transparent resize-none outline-none text-xs leading-relaxed max-h-24 overflow-y-auto"
                  style={{ minHeight: '38px' }}
                />
                <button
                  onClick={() => handleSend()}
                  disabled={!input.trim() || isLoading}
                  className={`absolute right-1.5 bottom-1.5 p-1.5 rounded-lg transition-all disabled:opacity-30 disabled:cursor-not-allowed ${
                    isLight
                      ? 'bg-zinc-900 text-white hover:bg-black'
                      : 'bg-white text-zinc-950 hover:bg-zinc-200'
                  }`}
                  aria-label="Send query"
                  title="Submit (Enter)"
                >
                  <Send size={13} />
                </button>
              </div>

              <div className="mt-2 flex items-center justify-between text-[10px] opacity-40 px-1 font-mono">
                <span>Strictly for word meanings & sentences</span>
                <span>Enter ↵</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

function renderAssistantResponse(
  msg: Message,
  isLight: boolean,
  copiedId: string | null,
  isPlayingAudio: boolean,
  onPlayPronunciation: (word: string, audioUrl?: string) => void,
  onCopy: (text: string, id: string) => void
) {
  const resp = msg.response
  if (!resp) return null

  // 1. Strict Guardrail Notice
  if (resp.type === 'out-of-scope') {
    return (
      <div
        className={`p-3.5 rounded-xl border ${
          isLight
            ? 'bg-amber-500/5 border-amber-500/20 text-amber-900'
            : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
        }`}
      >
        <div className="flex items-center gap-1.5 font-medium mb-1 text-xs">
          <span>Reading Scope Restriction</span>
        </div>
        <p className="text-xs leading-relaxed opacity-90">{resp.message}</p>
      </div>
    )
  }

  // 2. Error Message
  if (resp.type === 'error') {
    return (
      <div
        className={`p-3.5 rounded-xl border ${
          isLight
            ? 'bg-red-50 border-red-200 text-red-900'
            : 'bg-red-500/10 border-red-500/25 text-red-200'
        }`}
      >
        <p className="text-xs leading-relaxed">{resp.message}</p>
      </div>
    )
  }

  // 3. Word Definition View
  if (resp.type === 'word-definition') {
    const data = resp.data as WordDefinitionResult
    const copyText = `${data.word}${data.phonetic ? ` [${data.phonetic}]` : ''}: ${data.meanings
      .map((m) => `(${m.partOfSpeech}) ${m.definitions[0]?.definition}`)
      .join('; ')}`

    return (
      <div
        className={`p-4 rounded-xl border space-y-3 ${
          isLight
            ? 'bg-white border-zinc-200/90 shadow-xs'
            : 'bg-white/[0.03] border-white/10 shadow-md'
        }`}
      >
        {/* Top: Word title & pronunciation */}
        <div className="flex items-start justify-between border-b pb-2.5 border-inherit">
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-base font-serif font-bold tracking-tight capitalize">
                {data.word}
              </h4>
              {data.phonetic && (
                <span className="font-mono text-xs opacity-60">/{data.phonetic}/</span>
              )}
            </div>
            <span className="text-[10px] font-mono uppercase tracking-wider opacity-40">
              Dictionary Definition
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => onPlayPronunciation(data.word, data.audioUrl)}
              disabled={isPlayingAudio}
              className="p-1.5 rounded-md hover:bg-black/5 dark:hover:bg-white/10 opacity-70 hover:opacity-100 transition-colors"
              title="Listen to pronunciation"
              aria-label="Play pronunciation audio"
            >
              <Volume2 size={14} className={isPlayingAudio ? 'animate-pulse text-blue-400' : ''} />
            </button>
            <button
              onClick={() => onCopy(copyText, msg.id)}
              className="p-1.5 rounded-md hover:bg-black/5 dark:hover:bg-white/10 opacity-70 hover:opacity-100 transition-colors"
              title="Copy definition"
              aria-label="Copy definition to clipboard"
            >
              {copiedId === msg.id ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
            </button>
          </div>
        </div>

        {/* Meanings */}
        <div className="space-y-2.5 pt-1">
          {data.meanings.map((meaning, mIdx) => (
            <div key={mIdx} className="space-y-1">
              <span className="inline-block text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 opacity-80">
                {meaning.partOfSpeech}
              </span>
              <ul className="space-y-1.5 pl-2 list-none">
                {meaning.definitions.map((def, dIdx) => (
                  <li key={dIdx} className="leading-relaxed">
                    <span className="opacity-90">{def.definition}</span>
                    {def.example && (
                      <p className="mt-0.5 text-[11px] italic opacity-60 border-l border-current/20 pl-2">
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

  // 4. Sentence / Context Meaning View
  if (resp.type === 'sentence-explanation') {
    const data = resp.data as SentenceExplanationResult
    const copyText = `${data.targetWord ? `[${data.targetWord}] ` : ''}${data.simplifiedMeaning}`

    return (
      <div
        className={`p-4 rounded-xl border space-y-3 ${
          isLight
            ? 'bg-white border-zinc-200/90 shadow-xs'
            : 'bg-white/[0.03] border-white/10 shadow-md'
        }`}
      >
        <div className="flex items-start justify-between border-b pb-2.5 border-inherit">
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-serif font-bold tracking-tight">
                {data.targetWord ? `Meaning of “${data.targetWord}”` : 'Sentence Meaning'}
              </h4>
            </div>
            <span className="text-[10px] font-mono uppercase tracking-wider opacity-40">
              Contextual Reading Breakdown
            </span>
          </div>

          <button
            onClick={() => onCopy(copyText, msg.id)}
            className="p-1.5 rounded-md hover:bg-black/5 dark:hover:bg-white/10 opacity-70 hover:opacity-100 transition-colors"
            title="Copy explanation"
            aria-label="Copy explanation to clipboard"
          >
            {copiedId === msg.id ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
          </button>
        </div>

        {/* Simplified Meaning */}
        <div className="space-y-1.5">
          <p className="text-xs leading-relaxed font-medium opacity-95">
            {data.simplifiedMeaning}
          </p>
          {data.contextualNuance && (
            <p className="text-[11px] opacity-60 leading-relaxed italic border-l border-current/20 pl-2">
              {data.contextualNuance}
            </p>
          )}
        </div>

        {/* Key Vocabulary Chips */}
        {data.keyVocabulary && data.keyVocabulary.length > 0 && (
          <div className="pt-2 border-t border-inherit space-y-1.5">
            <span className="text-[10px] font-mono uppercase tracking-wider opacity-50">
              Key Vocabulary
            </span>
            <div className="space-y-1">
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

