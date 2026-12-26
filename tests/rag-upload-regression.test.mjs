import test from 'node:test'
import assert from 'node:assert/strict'
import { indexedDB as fakeIDB, IDBKeyRange as FakeIDBKeyRange } from 'fake-indexeddb'

globalThis.indexedDB = fakeIDB
globalThis.IDBKeyRange = FakeIDBKeyRange

const {
  computeDocumentFingerprint,
  detectDocumentFormat,
  looksLikeHtmlFile,
} = await import('../src/lib/fingerprint.ts')
const {
  formatIndexedDbError,
  getDocumentRecord,
  resetDBConnection,
  saveDocumentRecord,
} = await import('../src/lib/db.ts')
const {
  subscribeAiSettings,
  updateAiSettings,
} = await import('../src/rag/providers/settings.ts')
const { RagEngineImpl } = await import('../src/rag/engine/ragEngine.ts')
const { EMBEDDING_PRESETS } = await import('../src/rag/config.ts')

test('Upload helpers: HTML detection, format detection, and SHA-256 fallback match subtle digest', async () => {
  const sample = new TextEncoder().encode('%PDF-1.7\nSample PDF bytes for deterministic hash check.')
  const blob = new Blob([sample], { type: 'application/pdf' })

  const subtleHash = await computeDocumentFingerprint(blob)
  assert.equal(subtleHash.length, 64)

  const originalCrypto = globalThis.crypto
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: {},
  })
  try {
    const fallbackHash = await computeDocumentFingerprint(blob)
    assert.equal(fallbackHash, subtleHash)
  } finally {
    Object.defineProperty(globalThis, 'crypto', {
      configurable: true,
      value: originalCrypto,
    })
  }

  const htmlBlob = new Blob(['<!DOCTYPE html><html><body>404</body></html>'], { type: 'text/html' })
  assert.equal(await looksLikeHtmlFile(htmlBlob), true)
  assert.equal(await looksLikeHtmlFile(blob), false)
  assert.equal(await detectDocumentFormat(blob, 'renamed.bin'), 'pdf')
})

test('DB storage: saveDocumentRecord persists cleanly and formatIndexedDbError clarifies vague failures', async () => {
  resetDBConnection()
  const blob = new Blob(['%PDF-1.4\nhello world'], { type: 'application/pdf' })
  await saveDocumentRecord({
    metadata: {
      id: 'upload-test-1',
      title: 'Test PDF',
      author: 'Author',
      format: 'pdf',
      fileSize: blob.size,
      createdAt: Date.now(),
      lastOpenedAt: Date.now(),
    },
    fileBlob: blob,
  })

  const loaded = await getDocumentRecord('upload-test-1')
  assert.ok(loaded)
  assert.equal(loaded.metadata.title, 'Test PDF')

  const quotaErr = formatIndexedDbError(
    Object.assign(new Error('disk full'), { name: 'QuotaExceededError' }),
    'fallback',
  )
  assert.match(quotaErr.message, /storage is full/i)

  const unreadableErr = formatIndexedDbError(
    Object.assign(new Error(''), { name: 'NotReadableError' }),
    'fallback',
  )
  assert.match(unreadableErr.message, /Could not read this file/i)
})

test('AI settings: subscribeAiSettings notifies listeners immediately on updates', () => {
  const store = new Map()
  const mockStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
  }

  let calls = 0
  const unsub = subscribeAiSettings(() => {
    calls++
  })

  try {
    updateAiSettings({ answerLength: 'short' }, mockStorage)
    assert.equal(calls, 1)
  } finally {
    unsub()
  }
})

test('RagEngine.init accepts top-level Comlink-safe onEvent callback and emits status updates', async () => {
  resetDBConnection()
  const engine = new RagEngineImpl()
  const events = []

  await engine.init(
    { wasmPaths: '/ort/', preferWebGPU: false },
    (event) => {
      events.push(event)
    },
  )

  await engine.beginDocument({
    documentId: 'comlink-init-test',
    format: 'epub',
    title: 'Sample',
    author: 'Tester',
    embedding: EMBEDDING_PRESETS.standard,
  })

  await engine.appendBlocks(
    'comlink-init-test',
    { index: 0, href: 'ch1.xhtml', label: 'Chapter 1' },
    [
      {
        kind: 'paragraph',
        text: 'Alice followed the White Rabbit down into the quiet underground tunnel.',
        locator: { kind: 'epub', href: 'ch1.xhtml', spineIndex: 0 },
        source: 'text',
      },
    ],
  )

  const { chunkCount } = await engine.finishChunking('comlink-init-test')
  assert.equal(chunkCount, 1)
  assert.ok(events.some((e) => e.type === 'status' && e.status === 'extracting'))
  assert.ok(events.some((e) => e.type === 'status' && e.status === 'chunked'))
  await engine.dispose()
})

const { mapHttpError } = await import('../src/rag/providers/errors.ts')
const { createOpenAiCompatibleAdapter } = await import('../src/rag/providers/openaiCompatible.ts')
const { getProviderDefinition } = await import('../src/rag/providers/catalog.ts')
const { runAskQuestion, isOverviewQuestion } = await import('../src/rag/generation/answerService.ts')
const { getDefaultAiSettings } = await import('../src/rag/providers/settings.ts')

test('Provider errors & testConnection: parses JSON error cleanly and blocks unauthenticated testConnection', async () => {
  const err = mapHttpError(
    404,
    JSON.stringify({
      error: { code: 404, message: 'Requested entity was not found.', status: 'NOT_FOUND' },
    }),
    'gemini',
  )
  assert.equal(err.message, 'Requested entity was not found.')

  let fetchCalled = false
  const adapter = createOpenAiCompatibleAdapter(async () => {
    fetchCalled = true
    return new Response('{}', { status: 200 })
  })
  const gemini = getProviderDefinition('gemini')
  const res = await adapter.testConnection(
    { providerId: 'gemini', enabled: true },
    null,
    new AbortController().signal,
  )
  assert.equal(gemini?.id, 'gemini')
  assert.equal(res.ok, false)
  assert.match(res.message, /save your API key first/i)
  assert.equal(fetchCalled, false)
})

test('Overview retrieval: broad book/PDF overview questions use opening passages instead of false NOT_FOUND', async () => {
  assert.equal(isOverviewQuestion('so explain me what is this book pdf about'), true)
  assert.equal(isOverviewQuestion('Explain the main ideas in Page 1 clearly.'), true)
  assert.equal(isOverviewQuestion('What color was Mr. Darcy hat?'), false)

  const settings = getDefaultAiSettings()
  settings.models.default = { providerId: 'gemini', modelId: 'gemini-3.5-flash-lite' }

  const openingChunk = {
    id: 'doc-overview:0',
    documentId: 'doc-overview',
    ordinal: 0,
    parentOrdinal: 0,
    text: 'Language models process text by converting words into tokens and vector embeddings inside transformer layers.',
    breadcrumb: ['Introduction'],
    kinds: ['paragraph'],
    locator: { kind: 'pdf', page: 1, yTop: 100, positionRatio: 0.05 },
    charStart: 0,
    charEnd: 112,
    tokenEstimate: 25,
    source: 'text',
  }

  const fakeSelection = {
    provider: getProviderDefinition('gemini'),
    config: { providerId: 'gemini', enabled: true, consentGiven: true },
    modelId: 'gemini-3.5-flash-lite',
    displayName: 'Gemini 3.5 Flash-Lite',
    badge: 'free-tier',
    contextWindow: 32000,
    credentials: async () => 'AIzaFakeKey123456',
    adapter: {
      id: 'openai-compatible',
      async *streamChat() {
        yield { type: 'text', text: 'This PDF explains how transformer models process language [1].' }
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

  const persisted = []
  const msg = await runAskQuestion(
    {
      question: 'so explain me what is this book pdf about',
      threadId: 'thread-overview',
      documentKey: 'doc-overview',
      scope: { kind: 'book', documentId: 'doc-overview' },
      style: 'concise',
      spoilerGuard: false,
    },
    {
      loadSettings: () => settings,
      resolveModel: async () => fakeSelection,
      searchEngine: async () => ({
        items: [],
        relevance: 'none',
        diagnostics: { lexicalMs: 1, vectorMs: 1, totalMs: 2, candidates: 0 },
      }),
      getDocMeta: async () => ({
        documentId: 'doc-overview',
        format: 'pdf',
        title: 'Transformers Guide',
        author: 'Author',
        status: 'ready',
        pipelineVersion: 1,
        embedding: { modelId: 'm', dims: 384, pooling: 'cls', queryPrefix: '', docPrefix: '', dtype: 'q8' },
        units: [{ index: 0, label: 'Introduction', firstChunkOrdinal: 0, lastChunkOrdinal: 0 }],
        chunkCount: 1,
        parentCount: 1,
        totalChars: 112,
        embeddedCount: 1,
        scannedPages: [],
        ocrPages: [],
        skippedUnits: [],
        byteSize: 200,
        createdAt: 1,
        updatedAt: 1,
      }),
      getPassages: async () => [openingChunk],
      appendMessageFn: async (m) => {
        persisted.push(m)
      },
    },
  )

  assert.equal(msg.status, 'complete')
  assert.match(msg.content, /transformer models/i)
  assert.equal(msg.citations?.length, 1)
  assert.equal(persisted.length, 2)
})
