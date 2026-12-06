import test from 'node:test'
import assert from 'node:assert/strict'
import { indexedDB as fakeIDB, IDBKeyRange as FakeIDBKeyRange } from 'fake-indexeddb'

// Install fake-indexeddb globals before importing db modules
globalThis.indexedDB = fakeIDB
globalThis.IDBKeyRange = FakeIDBKeyRange

const {
  getDB,
  resetDBConnection,
  getDocumentRecord,
  getReadingProgressRecord,
  deleteDocumentRecord,
} = await import('../src/lib/db.ts')
const { RAG_STORES, upgradeRagStores } = await import('../src/rag/db/migrations.ts')
const {
  putRagDoc,
  getRagDoc,
  putChunks,
  getChunksRange,
  putVectorBatch,
  getVectorBatches,
  estimateRagBytes,
} = await import('../src/rag/db/ragDb.ts')

function seedV1Database() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('bunkai_storage', 1)
    req.onupgradeneeded = (event) => {
      const db = event.target.result
      const docStore = db.createObjectStore('documents', { keyPath: 'metadata.id' })
      docStore.createIndex('format', 'metadata.format', { unique: false })
      docStore.createIndex('lastOpenedAt', 'metadata.lastOpenedAt', { unique: false })

      const progStore = db.createObjectStore('progress', { keyPath: 'documentId' })
      progStore.createIndex('lastUpdated', 'lastUpdated', { unique: false })
    }
    req.onsuccess = () => {
      const db = req.result
      const tx = db.transaction(['documents', 'progress'], 'readwrite')
      tx.objectStore('documents').put({
        metadata: {
          id: 'doc-v1',
          title: 'Existing Book',
          author: 'Author One',
          format: 'epub',
          fileSize: 1024,
          createdAt: 1000,
          lastOpenedAt: 2000,
        },
        fileBlob: new Blob(['hello'], { type: 'application/epub+zip' }),
      })
      tx.objectStore('progress').put({
        documentId: 'doc-v1',
        format: 'epub',
        percentage: 0.42,
        lastUpdated: 2500,
      })
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => reject(tx.error)
    }
    req.onerror = () => reject(req.error)
  })
}

test('DB v1 -> v2 migration preserves existing data, creates RAG stores, and cascades delete', async () => {
  // 1. Seed v1 database
  await seedV1Database()
  resetDBConnection()

  // 2. Open with v2 via getDB()
  const db = await getDB()
  assert.strictEqual(db.version, 2)

  for (const storeName of Object.values(RAG_STORES)) {
    assert.ok(db.objectStoreNames.contains(storeName), `Missing store ${storeName}`)
  }

  // Idempotency: calling upgradeRagStores again on an already-upgraded DB must not throw
  assert.doesNotThrow(() => upgradeRagStores(db, 2))

  // Existing v1 data intact
  const existingDoc = await getDocumentRecord('doc-v1')
  assert.ok(existingDoc)
  assert.strictEqual(existingDoc.metadata.title, 'Existing Book')

  const existingProg = await getReadingProgressRecord('doc-v1')
  assert.ok(existingProg)
  assert.strictEqual(existingProg.percentage, 0.42)

  // 3. Test ragDb accessors
  await putRagDoc({
    documentId: 'doc-v1',
    format: 'epub',
    title: 'Existing Book',
    author: 'Author One',
    status: 'embedding',
    pipelineVersion: 1,
    embedding: {
      modelId: 'Snowflake/snowflake-arctic-embed-xs',
      dims: 384,
      pooling: 'cls',
      queryPrefix: 'Represent this sentence for searching relevant passages: ',
      docPrefix: '',
      dtype: 'q8',
    },
    units: [],
    chunkCount: 2,
    parentCount: 1,
    totalChars: 200,
    embeddedCount: 0,
    scannedPages: [],
    ocrPages: [],
    skippedUnits: [],
    byteSize: 200,
    createdAt: 3000,
    updatedAt: 3000,
  })

  await putChunks([
    {
      id: 'doc-v1:c:0',
      documentId: 'doc-v1',
      ordinal: 0,
      parentOrdinal: 0,
      text: 'Passage zero',
      breadcrumb: ['Existing Book', 'Chapter 1'],
      kinds: ['paragraph'],
      locator: { kind: 'epub', positionRatio: 0 },
      charStart: 0,
      charEnd: 12,
      tokenEstimate: 3,
      source: 'text',
    },
    {
      id: 'doc-v1:c:1',
      documentId: 'doc-v1',
      ordinal: 1,
      parentOrdinal: 0,
      text: 'Passage one',
      breadcrumb: ['Existing Book', 'Chapter 1'],
      kinds: ['paragraph'],
      locator: { kind: 'epub', positionRatio: 0.5 },
      charStart: 12,
      charEnd: 23,
      tokenEstimate: 3,
      source: 'text',
    },
  ])

  const rangeChunks = await getChunksRange('doc-v1', 0, 1)
  assert.strictEqual(rangeChunks.length, 2)
  assert.strictEqual(rangeChunks[1].text, 'Passage one')

  const vecBuffer = new Float32Array(2 * 384).buffer
  await putVectorBatch(
    {
      documentId: 'doc-v1',
      batchIndex: 0,
      firstOrdinal: 0,
      count: 2,
      dims: 384,
      vectors: vecBuffer,
    },
    2,
  )

  const updatedDoc = await getRagDoc('doc-v1')
  assert.strictEqual(updatedDoc?.embeddedCount, 2)
  assert.ok((await estimateRagBytes()) >= 200 + vecBuffer.byteLength)

  const batches = await getVectorBatches('doc-v1')
  assert.strictEqual(batches.length, 1)
  assert.strictEqual(batches[0].count, 2)

  // Seed per-book thread + library thread referencing doc-v1
  await new Promise((resolve, reject) => {
    const tx = db.transaction(['chat_threads', 'chat_messages'], 'readwrite')
    tx.objectStore('chat_threads').put({
      id: 'thread-book',
      documentKey: 'doc-v1',
      title: 'Book thread',
      createdAt: 1,
      updatedAt: 1,
      messageCount: 1,
    })
    tx.objectStore('chat_messages').put({
      id: 'msg-book',
      threadId: 'thread-book',
      role: 'user',
      content: 'Hi',
      createdAt: 1,
    })
    tx.objectStore('chat_threads').put({
      id: 'thread-lib',
      documentKey: 'library',
      title: 'Library thread',
      createdAt: 1,
      updatedAt: 1,
      messageCount: 1,
    })
    tx.objectStore('chat_messages').put({
      id: 'msg-lib',
      threadId: 'thread-lib',
      role: 'assistant',
      content: 'Answer',
      createdAt: 1,
      scope: { kind: 'library', documentIds: ['doc-v1', 'doc-other'] },
    })
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })

  // 4. Cascade delete doc-v1
  await deleteDocumentRecord('doc-v1')

  assert.strictEqual(await getDocumentRecord('doc-v1'), null)
  assert.strictEqual(await getReadingProgressRecord('doc-v1'), null)
  assert.strictEqual(await getRagDoc('doc-v1'), null)
  assert.strictEqual((await getChunksRange('doc-v1', 0, 10)).length, 0)
  assert.strictEqual((await getVectorBatches('doc-v1')).length, 0)

  // Verify book thread deleted & library message dropped doc-v1
  await new Promise((resolve, reject) => {
    const tx = db.transaction(['chat_threads', 'chat_messages'], 'readonly')
    const tBookReq = tx.objectStore('chat_threads').get('thread-book')
    const mBookReq = tx.objectStore('chat_messages').get('msg-book')
    const tLibReq = tx.objectStore('chat_threads').get('thread-lib')
    const mLibReq = tx.objectStore('chat_messages').get('msg-lib')

    tx.oncomplete = () => {
      assert.strictEqual(tBookReq.result, undefined)
      assert.strictEqual(mBookReq.result, undefined)
      assert.ok(tLibReq.result)
      assert.deepStrictEqual(mLibReq.result.scope.documentIds, ['doc-other'])
      resolve()
    }
    tx.onerror = () => reject(tx.error)
  })
})
