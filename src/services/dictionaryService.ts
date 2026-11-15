/**
 * BunKai Dictionary & Contextual Word Helper Service
 * 
 * Strict Scope Enforcement:
 * Exclusively provides word definitions, pronunciation, vocabulary in context,
 * and simplified sentence explanations for readers.
 * 
 * Rejects general-purpose chatbot prompts, coding queries, trivia, and open-ended chit-chat.
 */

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
  source: 'dictionary-api' | 'ai' | 'fallback'
}

export interface SentenceExplanationResult {
  originalText: string
  targetWord?: string
  simplifiedMeaning: string
  contextualNuance?: string
  keyVocabulary?: { word: string; meaning: string }[]
  source: 'ai-context' | 'local-breakdown'
}

export type WordHelperResponse =
  | { type: 'out-of-scope'; message: string }
  | { type: 'word-definition'; data: WordDefinitionResult }
  | { type: 'sentence-explanation'; data: SentenceExplanationResult }
  | { type: 'error'; message: string }

// Words or phrases commonly used for non-dictionary/general-purpose chatbot prompts
const OUT_OF_SCOPE_PATTERNS = [
  /\b(write|generate|code|create)\s+(a|an\s+)?(\w+\s+)*(script|program|function|code|website|app|essay|poem|song|story)\b/i,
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

  // If it matches general chatbot query patterns
  for (const pattern of OUT_OF_SCOPE_PATTERNS) {
    if (pattern.test(trimmed)) {
      return true
    }
  }

  // If it looks like code syntax (e.g., function() {}, import x from y, <div>, const x =)
  if (
    /^(const|let|var|function|def|class|import|export|SELECT\s+|<\w+>)/.test(trimmed) ||
    /=>|\{\s*return|\bconsole\.log\b/.test(trimmed)
  ) {
    return true
  }

  return false
}

/**
 * Normalizes a word string for dictionary lookup (strips trailing punctuation, quotes, etc.)
 */
export function cleanWord(raw: string): string {
  return raw
    .trim()
    .replace(/^["'“‘(]+/, '')
    .replace(/[.,!?;:"'”’)]+$/, '')
    .toLowerCase()
}

/**
 * Looks up a single word using the Free Dictionary API.
 */
export async function lookupWord(rawWord: string): Promise<WordDefinitionResult | null> {
  const word = cleanWord(rawWord)
  if (!word || word.includes(' ')) return null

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

    const meanings: WordMeaning[] = []
    if (Array.isArray(firstEntry.meanings)) {
      for (const m of firstEntry.meanings) {
        const defs = Array.isArray(m.definitions)
          ? m.definitions.slice(0, 3).map((d: { definition: string; example?: string; synonyms?: string[] }) => ({
              definition: d.definition,
              example: d.example,
              synonyms: Array.isArray(d.synonyms) ? d.synonyms.slice(0, 4) : undefined,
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

    return {
      word: firstEntry.word || word,
      phonetic,
      audioUrl,
      meanings,
      source: 'dictionary-api',
    }
  } catch (err) {
    console.warn(`Free Dictionary API error for "${word}":`, err)
    return null
  }
}

/**
 * Attempts to call the serverless /api/word-helper endpoint if available.
 */
async function callWordHelperApi(text: string, context?: string): Promise<SentenceExplanationResult | null> {
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 4000)

    const res = await fetch('/api/word-helper', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, context }),
      signal: controller.signal,
    })

    clearTimeout(timeout)
    if (!res.ok) return null

    const json = await res.json()
    if (json && json.simplifiedMeaning) {
      return {
        originalText: text,
        targetWord: json.targetWord,
        simplifiedMeaning: json.simplifiedMeaning,
        contextualNuance: json.contextualNuance,
        keyVocabulary: json.keyVocabulary,
        source: 'ai-context',
      }
    }
  } catch {
    // API not mounted or timeout; fallback gracefully
  }
  return null
}

/**
 * Extract words from a sentence that are likely to be the core vocabulary.
 */
function extractProminentWords(sentence: string): string[] {
  const commonStopWords = new Set([
    'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i', 'it', 'for', 'not', 'on', 'with', 'he',
    'as', 'you', 'do', 'at', 'this', 'but', 'his', 'by', 'from', 'they', 'we', 'say', 'her', 'she', 'or',
    'an', 'will', 'my', 'one', 'all', 'would', 'there', 'their', 'what', 'so', 'up', 'out', 'if', 'about',
    'who', 'get', 'which', 'go', 'me', 'when', 'make', 'can', 'like', 'time', 'no', 'just', 'him', 'know',
    'take', 'people', 'into', 'year', 'your', 'good', 'some', 'could', 'them', 'see', 'other', 'than', 'then',
    'now', 'look', 'only', 'come', 'its', 'over', 'think', 'also', 'back', 'after', 'use', 'two', 'how',
    'our', 'work', 'first', 'well', 'way', 'even', 'new', 'want', 'because', 'any', 'these', 'give', 'day',
    'most', 'us', 'is', 'was', 'are', 'were', 'been', 'had', 'has', 'very', 'did', 'does', 'said',
  ])

  const tokens = sentence
    .replace(/[^\w\s-]/g, ' ')
    .split(/\s+/)
    .map(cleanWord)
    .filter((w) => w.length > 3 && !commonStopWords.has(w))

  // Return up to 3 unique prominent words
  return Array.from(new Set(tokens)).slice(0, 3)
}

/**
 * Client-side semantic interpreter when offline or running without backend.
 */
async function fallbackSentenceInterpreter(text: string, targetWord?: string): Promise<SentenceExplanationResult> {
  const candidateWords = targetWord ? [cleanWord(targetWord)] : extractProminentWords(text)
  const vocabList: { word: string; meaning: string }[] = []

  for (const w of candidateWords) {
    const lookedUp = await lookupWord(w)
    if (lookedUp && lookedUp.meanings.length > 0) {
      const topDef = lookedUp.meanings[0].definitions[0]?.definition
      if (topDef) {
        vocabList.push({
          word: lookedUp.word,
          meaning: `(${lookedUp.meanings[0].partOfSpeech}) ${topDef}`,
        })
      }
    }
  }

  // Generate clear plain-language breakdown
  let simplified = ''
  if (targetWord && vocabList.length > 0) {
    simplified = `In this sentence, "${targetWord}" is used to describe: ${vocabList[0].meaning}.`
  } else if (vocabList.length > 0) {
    simplified = `This sentence expresses an idea centered on key terms like "${vocabList.map((v) => v.word).join('", "')}".`
  } else {
    simplified = `This passage conveys: "${text.trim()}".`
  }

  return {
    originalText: text,
    targetWord,
    simplifiedMeaning: simplified,
    contextualNuance: 'Plain language reading clarification.',
    keyVocabulary: vocabList.length > 0 ? vocabList : undefined,
    source: 'local-breakdown',
  }
}

/**
 * Main dispatcher for all Word Helper queries.
 */
export async function queryWordHelper(rawQuery: string): Promise<WordHelperResponse> {
  const query = rawQuery.trim()
  if (!query) {
    return { type: 'error', message: 'Please enter a word or sentence to explain.' }
  }

  // 1. Strict Scope Check
  if (isOutOfScope(query)) {
    return {
      type: 'out-of-scope',
      message:
        'I am BunKai’s reading dictionary assistant. I can only help you define words, explain phrases, or clarify sentences from your reading. Please enter a word (e.g. "ephemeral") or a sentence to explain.',
    }
  }

  // 2. Detect Mode: Single word vs. Word with context vs. Sentence
  // Pattern: "Word - Sentence" or "Word in: Sentence"
  const contextMatch = query.match(/^([A-Za-z'-]+)\s*(?:—|-|:|in)\s+(.+)$/i)

  if (contextMatch && contextMatch[1].length < 30) {
    const targetWord = contextMatch[1].trim()
    const contextSentence = contextMatch[2].trim()

    // Try serverless API first
    const apiResult = await callWordHelperApi(contextSentence, targetWord)
    if (apiResult) {
      return { type: 'sentence-explanation', data: apiResult }
    }

    // Fallback client breakdown
    const fallback = await fallbackSentenceInterpreter(contextSentence, targetWord)
    return { type: 'sentence-explanation', data: fallback }
  }

  // If input is 1 or 2 words without punctuation -> Single word lookup
  const words = query.split(/\s+/).filter(Boolean)
  if (words.length <= 2 && !query.includes('.') && !query.includes('!') && !query.includes('?')) {
    const singleWordResult = await lookupWord(query)
    if (singleWordResult) {
      return { type: 'word-definition', data: singleWordResult }
    }

    // If Free Dictionary API didn't find the exact term, try serverless or intelligent breakdown
    const apiResult = await callWordHelperApi(query)
    if (apiResult) {
      return { type: 'sentence-explanation', data: apiResult }
    }

    return {
      type: 'error',
      message: `Could not find a dictionary entry for "${query}". Check your spelling or try including the sentence where you saw it.`,
    }
  }

  // If input is a longer phrase or full sentence -> Sentence interpretation
  const apiResult = await callWordHelperApi(query)
  if (apiResult) {
    return { type: 'sentence-explanation', data: apiResult }
  }

  const fallback = await fallbackSentenceInterpreter(query)
  return { type: 'sentence-explanation', data: fallback }
}
