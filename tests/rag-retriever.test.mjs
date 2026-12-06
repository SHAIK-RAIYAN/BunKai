import test from 'node:test'
import assert from 'node:assert/strict'
import { runHybridRetrieval } from '../src/rag/engine/retriever.ts'
import { buildLexicalIndexForChunks } from '../src/rag/engine/lexicalIndex.ts'
import { l2Normalize } from '../src/rag/engine/vectorIndex.ts'
import { PARENT_MAX_TOKENS } from '../src/rag/config.ts'

function makeFakeBook(docId, count, dims = 4) {
  const chunks = []
  const parents = []
  const data = new Float32Array(count * dims)

  for (let i = 0; i < count; i++) {
    const parentOrd = Math.floor(i / 4)
    chunks.push({
      id: `${docId}:c:${i}`,
      documentId: docId,
      ordinal: i,
      parentOrdinal: parentOrd,
      text: i === 2 ? 'The compass needle pointed due north toward the lighthouse.' : `General passage ${i} about sailing.`,
      breadcrumb: ['Book', `Chapter ${parentOrd + 1}`],
      kinds: ['paragraph'],
      locator: { kind: 'epub', spineIndex: parentOrd, positionRatio: i / count },
      charStart: i * 50,
      charEnd: (i + 1) * 50,
      tokenEstimate: 300,
      source: 'text',
    })

    const vec = l2Normalize(new Float32Array(i === 2 ? [1, 0, 0, 0] : [0, 1, 0, 0]))
    data.set(vec, i * dims)
  }

  for (let p = 0; p < Math.ceil(count / 4); p++) {
    parents.push({
      id: `${docId}:p:${p}`,
      documentId: docId,
      ordinal: p,
      firstChunkOrdinal: p * 4,
      lastChunkOrdinal: Math.min(count - 1, p * 4 + 3),
      breadcrumb: ['Book', `Chapter ${p + 1}`],
      tokenEstimate: 1200,
    })
  }

  const units = parents.map((p) => ({
    index: p.ordinal,
    label: `Chapter ${p.ordinal + 1}`,
    firstChunkOrdinal: p.firstChunkOrdinal,
    lastChunkOrdinal: p.lastChunkOrdinal,
  }))

  return {
    doc: {
      documentId: docId,
      format: 'epub',
      title: `Book ${docId}`,
      author: 'Author',
      status: 'ready',
      pipelineVersion: 1,
      embedding: { modelId: 'm', dims, pooling: 'cls', queryPrefix: '', docPrefix: '', dtype: 'q8' },
      units,
      chunkCount: count,
      parentCount: parents.length,
      totalChars: count * 50,
      embeddedCount: count,
      scannedPages: [],
      ocrPages: [],
      skippedUnits: [],
      byteSize: 1000,
      createdAt: 1,
      updatedAt: 1,
    },
    chunks,
    parents,
    shard: { documentId: docId, dims, count, data, ordinalBase: 0 },
    lexical: buildLexicalIndexForChunks(chunks, 'en'),
  }
}

test('Retriever: scope filters, parent expansion cap, and relevance gate work', async () => {
  const b1 = makeFakeBook('b1', 8)
  const deps = {
    getDocRecord: async (id) => (id === 'b1' ? b1.doc : null),
    getVectorsFor: async (id) => (id === 'b1' ? b1.shard : null),
    getLexicalFor: async (id) => (id === 'b1' ? b1.lexical : null),
    getPassages: async (_id, from, to) => b1.chunks.slice(from, to + 1),
    getParent: async (_id, pOrd) => b1.parents[pOrd] ?? null,
    embedQuery: async () => l2Normalize(new Float32Array([1, 0, 0, 0])),
  }

  // 1. Good match on ordinal 2
  const res = await runHybridRetrieval({ query: 'compass lighthouse', documentIds: ['b1'] }, deps)
  assert.strictEqual(res.relevance, 'good')
  assert.ok(res.items.length >= 1)
  assert.ok(res.items[0].hitOrdinals.includes(2))
  assert.ok(res.items[0].tokenEstimate <= PARENT_MAX_TOKENS)

  // 2. Chapter filter restricting to chapter 2 (unitIndex 1 -> ordinals 4..7) excludes ordinal 2
  const ch2 = await runHybridRetrieval(
    {
      query: 'compass lighthouse',
      documentIds: ['b1'],
      filters: { unitIndex: [{ documentId: 'b1', unitIndex: 1 }] },
    },
    deps,
  )
  for (const item of ch2.items) {
    assert.ok(item.passages.every((p) => p.ordinal >= 4))
  }

  // 3. Zero vector similarity + not in lexical -> relevance 'none'
  const zeroDeps = {
    ...deps,
    embedQuery: async () => l2Normalize(new Float32Array([0, 0, 1, 0])),
  }
  const noneRes = await runHybridRetrieval({ query: 'quantum entanglement', documentIds: ['b1'] }, zeroDeps)
  assert.strictEqual(noneRes.relevance, 'none')
})

test('Retriever: multi-book mode caps items at 4 per book', async () => {
  const b1 = makeFakeBook('b1', 12)
  const b2 = makeFakeBook('b2', 12)
  const books = { b1, b2 }

  const deps = {
    getDocRecord: async (id) => books[id]?.doc ?? null,
    getVectorsFor: async (id) => books[id]?.shard ?? null,
    getLexicalFor: async (id) => books[id]?.lexical ?? null,
    getPassages: async (id, from, to) => books[id].chunks.slice(from, to + 1),
    getParent: async (id, pOrd) => books[id].parents[pOrd] ?? null,
    embedQuery: async () => l2Normalize(new Float32Array([0, 1, 0, 0])),
  }

  const res = await runHybridRetrieval(
    { query: 'sailing', documentIds: ['b1', 'b2'], k: 8 },
    deps,
  )
  const b1Hits = res.items.filter((i) => i.documentId === 'b1').reduce((s, i) => s + i.hitOrdinals.length, 0)
  const b2Hits = res.items.filter((i) => i.documentId === 'b2').reduce((s, i) => s + i.hitOrdinals.length, 0)
  assert.ok(b1Hits <= 4)
  assert.ok(b2Hits <= 4)
})
