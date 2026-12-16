import test from 'node:test'
import assert from 'node:assert/strict'
import { runAskQuestion } from '../src/rag/generation/answerService.ts'
import { ProviderError } from '../src/rag/providers/errors.ts'
import { getProviderDefinition } from '../src/rag/providers/catalog.ts'
import { getDefaultAiSettings } from '../src/rag/providers/settings.ts'

function makeSearchResult(relevance = 'good') {
  if (relevance === 'none') {
    return {
      items: [],
      relevance: 'none',
      diagnostics: { lexicalMs: 1, vectorMs: 1, totalMs: 2, candidates: 0 },
    }
  }
  return {
    items: [
      {
        documentId: 'doc-1',
        parentOrdinal: 0,
        hitOrdinals: [0],
        score: 0.9,
        tokenEstimate: 20,
        passages: [
          {
            id: 'doc-1:0',
            documentId: 'doc-1',
            ordinal: 0,
            parentOrdinal: 0,
            text: 'Mr. Darcy has ten thousand a year and lives at Pemberley.',
            breadcrumb: ['Chapter 3'],
            kinds: ['paragraph'],
            locator: {
              kind: 'epub',
              spineIndex: 2,
              cfi: 'epubcfi(/6/6!/4/0:0)',
              positionRatio: 0.1,
            },
            charStart: 0,
            charEnd: 56,
            tokenEstimate: 20,
            source: 'text',
          },
        ],
      },
    ],
    relevance,
    diagnostics: { lexicalMs: 1, vectorMs: 1, totalMs: 2, candidates: 1 },
  }
}

test('AnswerService: relevance=none skips LLM and persists not-found message', async () => {
  let adapterCalled = false
  const persisted = []
  const settings = getDefaultAiSettings()
  settings.models.default = { providerId: 'gemini', modelId: 'gemini-3.5-flash-lite' }

  const msg = await runAskQuestion(
    {
      question: 'What is Elizabeth dog name?',
      threadId: 't1',
      documentKey: 'doc-1',
      scope: { kind: 'book', documentId: 'doc-1' },
      style: 'concise',
      spoilerGuard: false,
    },
    {
      loadSettings: () => settings,
      resolveModel: async () => ({
        provider: getProviderDefinition('gemini'),
        config: { providerId: 'gemini', enabled: true, consentGiven: true },
        modelId: 'gemini-3.5-flash-lite',
        displayName: 'Gemini 3.5 Flash-Lite',
        badge: 'free-tier',
        contextWindow: 32000,
        credentials: async () => 'AIzaTest12345678',
        adapter: {
          id: 'openai-compatible',
          async *streamChat() {
            adapterCalled = true
            yield { type: 'done' }
          },
          async complete() {
            adapterCalled = true
            return ''
          },
          async testConnection() {
            return { ok: true, message: 'ok' }
          },
        },
      }),
      searchEngine: async () => makeSearchResult('none'),
      getDocMeta: async () => null,
      appendMessageFn: async (m) => {
        persisted.push(m)
      },
    },
  )

  assert.equal(adapterCalled, false)
  assert.equal(msg.status, 'not-found')
  assert.equal(persisted.length, 2)
})

test('AnswerService: streams deltas, parses citations, and falls back on retryable error', async () => {
  const settings = getDefaultAiSettings()
  settings.models.default = { providerId: 'gemini', modelId: 'gemini-3.5-flash-lite' }
  settings.models.fallback = { providerId: 'groq', modelId: 'llama-3.1-8b-instant' }

  const events = []
  const msg = await runAskQuestion(
    {
      question: 'Where does Mr. Darcy live?',
      threadId: 't1',
      documentKey: 'doc-1',
      scope: { kind: 'book', documentId: 'doc-1' },
      style: 'concise',
      spoilerGuard: false,
      dispatch: (a) => events.push(a.type),
    },
    {
      loadSettings: () => settings,
      resolveModel: async (s) => {
        const pid = s.models.default?.providerId
        return {
          provider: getProviderDefinition(pid),
          config: { providerId: pid, enabled: true, consentGiven: true },
          modelId: s.models.default.modelId,
          displayName: pid === 'gemini' ? 'Gemini' : 'Groq',
          badge: 'free-tier',
          contextWindow: 8000,
          credentials: async () => 'key-12345678',
          adapter: {
            id: 'openai-compatible',
            async *streamChat() {
              if (pid === 'gemini') {
                throw new ProviderError({
                  code: 'QUOTA_EXHAUSTED',
                  message: 'Quota exceeded',
                  providerId: 'gemini',
                  retryable: false,
                })
              }
              yield { type: 'text', text: 'Mr. Darcy lives at Pemberley [1].' }
              yield { type: 'done', finishReason: 'stop' }
            },
            async complete() {
              return ''
            },
            async testConnection() {
              return { ok: true, message: 'ok' }
            },
          },
        }
      },
      searchEngine: async () => makeSearchResult('good'),
      getDocMeta: async () => ({
        documentId: 'doc-1',
        format: 'epub',
        title: 'Pride and Prejudice',
        author: 'Jane Austen',
        status: 'ready',
        pipelineVersion: 1,
        embedding: {
          modelId: 'Snowflake/snowflake-arctic-embed-xs',
          dims: 384,
          pooling: 'cls',
          queryPrefix: '',
          docPrefix: '',
          dtype: 'q8',
        },
        units: [{ index: 2, label: 'Chapter 3', firstChunkOrdinal: 0, lastChunkOrdinal: 5 }],
        chunkCount: 1,
        parentCount: 1,
        totalChars: 56,
        embeddedCount: 1,
        scannedPages: [],
        ocrPages: [],
        skippedUnits: [],
        byteSize: 100,
        createdAt: 1,
        updatedAt: 1,
      }),
      appendMessageFn: async () => {},
    },
  )

  assert.equal(msg.status, 'complete')
  assert.equal(msg.model?.providerId, 'groq')
  assert.equal(msg.citations?.length, 1)
  assert.equal(msg.citations?.[0].support, 'strong')
  assert.ok(events.includes('STREAM_FALLBACK'))
  assert.ok(events.includes('STREAM_DONE'))
})
