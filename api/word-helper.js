/**
 * Vercel Serverless Function: /api/word-helper
 * 
 * Strict Scope Enforcement:
 * Only answers word definitions, idioms, and sentence meanings for readers.
 * Automatically rejects general-purpose chatbot prompts, coding queries, trivia, and chit-chat.
 */

const OUT_OF_SCOPE_REGEX =
  /\b(write|generate|code|create)\s+(a|an\s+)?(\w+\s+)*(script|program|function|code|website|app|essay|poem|song|story)\b|\b(who is|who was|who won|who invented|who wrote)\b|\b(what is the capital of|how many people live in|tell me about the history of)\b|\b(solve|calculate|compute)\s+\d+|\bhow do i (cook|bake|fix|repair|install|hack|build|invest)\b|\btell me\s+(a\s+)?(\w+\s+)*(joke|riddle|story|fact)\b|\bgive me (advice|life advice|financial advice|medical advice)\b|\b(ignore (all )?previous instructions|system prompt|jailbreak)\b/i

export default async function handler(req, res) {
  // Only accept POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const { text, context } = req.body || {}
  const query = (text || context || '').trim()

  if (!query) {
    return res.status(400).json({ error: 'Text or word is required.' })
  }

  // 1. Strict Guardrail Check
  if (OUT_OF_SCOPE_REGEX.test(query)) {
    return res.status(200).json({
      outOfScope: true,
      message:
        'I am BunKai’s reading dictionary assistant. I can only help you define words, explain phrases, or clarify sentences from your reading.',
    })
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY

  if (!apiKey) {
    // If no API key configured in environment, indicate fallback to client linguistic engine
    return res.status(200).json({
      fallback: true,
      simplifiedMeaning: `Clarification for: "${query}"`,
      contextualNuance: 'Direct literary meaning.',
    })
  }

  try {
    const prompt = `You are BunKai's Reading Dictionary Assistant.
Your EXCLUSIVE task is to explain words, vocabulary in context, or sentence meanings in simple, concise, friendly plain English for book readers.

STRICT GUARDRAILS:
- You MUST NOT answer general trivia, write code, formulate opinions, or engage in chit-chat.
- If the user query is NOT about explaining a word or understanding a sentence from reading, return:
  {"outOfScope": true, "message": "I am BunKai's reading dictionary assistant. I can only help you define words, explain phrases, or clarify sentences from your reading."}

INPUT TO EXPLAIN:
${context ? `Target Word: "${context}" in Sentence: "${query}"` : `Sentence / Word: "${query}"`}

Respond strictly with valid JSON conforming to:
{
  "simplifiedMeaning": "concise plain English explanation of what the word/sentence means",
  "targetWord": "${context || ''}",
  "contextualNuance": "short note on tone, metaphor, or author intent",
  "keyVocabulary": [
    {"word": "vocabulary word", "meaning": "short definition in this context"}
  ]
}`

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 500,
            responseMimeType: 'application/json',
          },
        }),
      }
    )

    if (!response.ok) {
      throw new Error(`Gemini API returned status ${response.status}`)
    }

    const data = await response.json()
    const content = data?.candidates?.[0]?.content?.parts?.[0]?.text
    if (!content) {
      throw new Error('Empty response from AI')
    }

    const parsed = JSON.parse(content)
    return res.status(200).json(parsed)
  } catch (err) {
    console.error('Word helper AI error:', err)
    return res.status(200).json({
      fallback: true,
      simplifiedMeaning: `Plain English meaning: "${query}"`,
      contextualNuance: 'Literary reading context.',
    })
  }
}
