/**
 * BunKai Dictionary & Word Helper Dispatcher
 * 
 * Free, Private, Key-Free Reading Assistant:
 * - Single words -> Free Dictionary API (cached locally)
 * - Sentences, phrases, idioms, words in context -> Local WebLLM via WebGPU
 * - Strict scope enforcement (reading lexicon only; rejects coding, trivia, chat)
 * - Zero remote AI calls, zero external API keys
 */

import type {
  ModelInitProgress,
  SentenceExplanationResult,
} from './localLlmService.ts'

export interface WordMeaning {
  partOfSpeech: string
  definitions: {
    definition: string
    example?: string
    synonyms?: string[]
  }[]
}

export interface WordDefinitionResult {
  word: string
  phonetic?: string
  audioUrl?: string
  meanings: WordMeaning[]
  source: 'dictionary-api' | 'local-llm'
}

export type WordHelperResponse =
  | { type: 'word-definition'; data: WordDefinitionResult }
  | { type: 'sentence-explanation'; data: SentenceExplanationResult }
  | { type: 'out-of-scope'; message: string }
  | { type: 'webgpu-unavailable'; message: string }
  | { type: 'error'; message: string }

// In-memory cache for recent single-word dictionary lookups
const dictionaryCache = new Map<string, WordDefinitionResult>()

// Out-of-scope prompt patterns
const NON_LEXICON_PATTERNS = [
  /\b(write|generate|code|create|build)\s+(a|an\s+)?(\w+\s+)*(script|program|function|code|website|app|essay|poem|song|story)\b/i,
  /\b(who is|who was|who won|who invented|who wrote)\b/i,
  /\b(what is the capital of|how many people live in|tell me about the history of)\b/i,
  /\b(solve|calculate|compute)\s+\d+/i,
  /\bhow do i (cook|bake|fix|repair|install|hack|build|invest)\b/i,
  /\btell me\s+(a\s+)?(\w+\s+)*(joke|riddle|story|fact)\b/i,
  /\bgive me (advice|life advice|financial advice|medical advice)\b/i,
  /\b(ignore (all )?previous instructions|system prompt|jailbreak)\b/i,
]

/**
 * Checks if a query is outside the strict scope of a literary dictionary assistant.
 */
export function isOutOfScope(input: string): boolean {
  const trimmed = input.trim()
  if (!trimmed) return true

  // Check against general AI prompt patterns
  for (const pattern of NON_LEXICON_PATTERNS) {
    if (pattern.test(trimmed)) {
      return true
    }
  }

  // Check for code syntax
  if (
    /^(const|let|var|function|def|class|import|export|SELECT\s+|<\w+>)/.test(trimmed) ||
    /=>|\{\s*return|\bconsole\.log\b/.test(trimmed)
  ) {
    return true
  }

  return false
}

/**
 * Normalizes a word string for dictionary lookup.
 */
export function cleanWord(raw: string): string {
  return raw
    .trim()
    .replace(/^["'“‘(«]+/, '')
    .replace(/[.,!?;:"'”’)»]+$/, '')
    .toLowerCase()
}

/**
 * Looks up a single word using the Free Dictionary API with local caching.
 */
export async function lookupWord(rawWord: string): Promise<WordDefinitionResult | null> {
  const word = cleanWord(rawWord)
  if (!word || word.includes(' ')) return null

  // Check cache first
  if (dictionaryCache.has(word)) {
    return dictionaryCache.get(word)!
  }

  try {
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`)
    if (!res.ok) {
      if (res.status === 404) return null
      throw new Error(`Dictionary lookup returned status ${res.status}`)
    }

    const data = await res.json()
    if (!Array.isArray(data) || data.length === 0) return null

    const firstEntry = data[0]
    let phonetic: string | undefined = firstEntry.phonetic
    let audioUrl: string | undefined

    if (Array.isArray(firstEntry.phonetics)) {
      for (const p of firstEntry.phonetics) {
        if (!phonetic && p.text) phonetic = p.text
        if (!audioUrl && p.audio && p.audio.startsWith('http')) audioUrl = p.audio
      }
    }

    // Curate the top 1-2 most concise and relevant meanings per part of speech
    const meanings: WordMeaning[] = []
    if (Array.isArray(firstEntry.meanings)) {
      for (const m of firstEntry.meanings.slice(0, 2)) {
        const defs = Array.isArray(m.definitions)
          ? m.definitions.slice(0, 2).map((d: { definition: string; example?: string; synonyms?: string[] }) => ({
              definition: d.definition,
              example: d.example,
              synonyms: Array.isArray(d.synonyms) ? d.synonyms.slice(0, 3) : undefined,
            }))
          : []

        if (defs.length > 0) {
          meanings.push({
            partOfSpeech: m.partOfSpeech || 'definition',
            definitions: defs,
          })
        }
      }
    }

    const result: WordDefinitionResult = {
      word: firstEntry.word || word,
      phonetic,
      audioUrl,
      meanings,
      source: 'dictionary-api',
    }

    // Cache successful lookup (keep max 100 entries)
    if (dictionaryCache.size > 100) {
      const firstKey = dictionaryCache.keys().next().value
      if (firstKey) dictionaryCache.delete(firstKey)
    }
    dictionaryCache.set(word, result)

    return result
  } catch (err) {
    console.warn(`Free Dictionary API error for "${word}":`, err)
    return null
  }
}

export type InputClassification =
  | { kind: 'single-word'; word: string }
  | { kind: 'word-with-context'; targetWord: string; sentence: string }
  | { kind: 'sentence'; text: string }
  | { kind: 'out-of-scope' }

/**
 * Classifies the user's input into single word, word in context, or sentence.
 */
export function classifyInput(rawQuery: string): InputClassification {
  const query = rawQuery.trim()
  if (!query || isOutOfScope(query)) {
    return { kind: 'out-of-scope' }
  }

  // Check for "What does [word] mean in [sentence]" pattern
  const whatDoesMeanMatch = query.match(
    /^what\s+does\s+["'“‘]?([A-Za-z'-]+)["'”’]?\s+mean\s+in\s*[:—–-]?\s*["'“‘]?(.*?)["'”’]?\??$/i
  )
  if (whatDoesMeanMatch && whatDoesMeanMatch[1] && whatDoesMeanMatch[2].length > 5) {
    return {
      kind: 'word-with-context',
      targetWord: cleanWord(whatDoesMeanMatch[1]),
      sentence: whatDoesMeanMatch[2].trim(),
    }
  }

  // Check for "Word — Sentence" or "Word - Sentence" or "Word: Sentence"
  const dashMatch = query.match(/^([A-Za-z'-]{2,25})\s*(?:—|–|-|:)\s+(.+)$/)
  if (dashMatch && dashMatch[2].split(/\s+/).length >= 3) {
    return {
      kind: 'word-with-context',
      targetWord: cleanWord(dashMatch[1]),
      sentence: dashMatch[2].trim(),
    }
  }

  // Single word: 1 or 2 tokens without sentence punctuation (. ! ?)
  const tokens = query.split(/\s+/).filter(Boolean)
  if (tokens.length <= 2 && !/[.!?]/.test(query)) {
    return { kind: 'single-word', word: cleanWord(query) }
  }

  return { kind: 'sentence', text: query }
}

/**
 * Main dispatcher for all Word Helper queries.
 */
export async function queryWordHelper(
  rawQuery: string,
  onProgress?: (progress: ModelInitProgress) => void
): Promise<WordHelperResponse> {
  const query = rawQuery.trim()
  if (!query) {
    return { type: 'error', message: 'Please enter a word or sentence to explain.' }
  }

  const classification = classifyInput(query)

  // 1. Out of Scope Check
  if (classification.kind === 'out-of-scope') {
    return {
      type: 'out-of-scope',
      message:
        'I am BunKai’s reading dictionary assistant. I can only help you define words, explain phrases, or clarify sentences from your reading.',
    }
  }

  // 2. Single Word Lookup -> Free Dictionary API
  if (classification.kind === 'single-word') {
    const dictResult = await lookupWord(classification.word)
    if (dictResult) {
      return { type: 'word-definition', data: dictResult }
    }

    // If Free Dictionary API did not find it, try local LLM if WebGPU available
    const { checkWebGPUSupport, explainWithLocalLlm } = await import('./localLlmService.ts')
    const gpu = await checkWebGPUSupport()
    if (gpu.supported) {
      try {
        const llmResult = await explainWithLocalLlm(query, classification.word, onProgress)
        return { type: 'sentence-explanation', data: llmResult }
      } catch (err: unknown) {
        if (err instanceof Error && err.message === 'OUT_OF_SCOPE') {
          return {
            type: 'out-of-scope',
            message: 'I am BunKai’s reading dictionary assistant. Please enter a valid word or sentence.',
          }
        }
      }
    }

    return {
      type: 'error',
      message: `Could not find a dictionary entry for "${classification.word}". Check the spelling or provide the sentence where you saw it.`,
    }
  }

  // 3. Contextual Sentence or Word-with-Context -> Local WebLLM
  const { checkWebGPUSupport, explainWithLocalLlm } = await import('./localLlmService.ts')
  const gpuCheck = await checkWebGPUSupport()
  if (!gpuCheck.supported) {
    return {
      type: 'webgpu-unavailable',
      message:
        'Contextual sentence explanations run locally in your browser using WebGPU, which is not supported on this browser or device. Single-word dictionary lookups remain available anytime.',
    }
  }

  try {
    const targetWord = classification.kind === 'word-with-context' ? classification.targetWord : undefined
    const textToExplain = classification.kind === 'word-with-context' ? classification.sentence : classification.text

    const explanation = await explainWithLocalLlm(textToExplain, targetWord, onProgress)
    return { type: 'sentence-explanation', data: explanation }
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'OUT_OF_SCOPE') {
      return {
        type: 'out-of-scope',
        message:
          'I am BunKai’s reading dictionary assistant. I can only help you define words, explain phrases, or clarify sentences from your reading.',
      }
    }
    const msg = err instanceof Error ? err.message : 'An error occurred during local inference.'
    return { type: 'error', message: msg }
  }
}
