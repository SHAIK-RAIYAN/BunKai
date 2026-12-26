/**
 * RagEngine implementation (worker side).
 * Owns incremental chunking, embedding batches, IndexedDB persistence,
 * LRU index caching, and hybrid retrieval.
 * Normative rules: SYSTEM_ARCHITECTURE.md §7 & §10–11.
 */

import type MiniSearch from 'minisearch'
import {
  EMBED_BATCH_SIZE,
  EMBED_BATCH_SIZE_WEBGPU,
  EMBEDDING_PRESETS,
  MAX_LOADED_DOCS,
  MAX_LOADED_VECTORS,
  RAG_PIPELINE_VERSION,
  VECTOR_BATCH_RECORD_SIZE,
} from '../config.ts'
import {
  clearRagData,
  getAllChunks,
  getAllRagDocs,
  getChunksRange,
  getRagDoc,
  getVectorBatches,
  putChunks,
  putParents,
  putRagDoc,
  putVectorBatch,
} from '../db/ragDb.ts'
import { getDB } from '../../lib/db.ts'
import { RAG_STORES } from '../db/migrations.ts'
import { IncrementalChunker } from '../ingest/chunker.ts'
import {
  EngineError,
  type BeginDocumentInput,
  type Block,
  type EmbeddingSpec,
  type EngineEvent,
  type EngineInfo,
  type RagChunkRecord,
  type RagDocRecord,
  type RagEngine,
  type RagParentRecord,
  type RagUnitInput,
  type SearchRequest,
  type SearchResult,
} from '../types.ts'
import { RagEmbedder } from './embedder.ts'
import { buildLexicalIndexForChunks, type LexicalDoc } from './lexicalIndex.ts'
import { runHybridRetrieval } from './retriever.ts'
import { concatVectorBatches, type VectorShard } from './vectorIndex.ts'

interface LoadedDocIndex {
  doc: RagDocRecord
  shard: VectorShard | null
  lexical: MiniSearch<LexicalDoc>
  lastUsedAt: number
}

export class RagEngineImpl implements RagEngine {
  private embedder = new RagEmbedder()
  private activeSpec: EmbeddingSpec = EMBEDDING_PRESETS.standard
  private onEvent: (e: EngineEvent) => void = () => {}

  private chunkers = new Map<string, IncrementalChunker>()
  private pausedDocs = new Set<string>()
  private cancelledDocs = new Set<string>()
  private loadedIndexes = new Map<string, LoadedDocIndex>()

  async init(
    opts: {
      wasmPaths: string
      preferWebGPU: boolean
      onEvent?: (e: EngineEvent) => void
    },
    onEventArg?: (e: EngineEvent) => void,
  ): Promise<EngineInfo> {
    const callback = onEventArg ?? opts.onEvent ?? (() => {})
    this.onEvent = callback
    this.embedder.configure({
      wasmPaths: opts.wasmPaths,
      preferWebGPU: opts.preferWebGPU,
      onEvent: callback,
    })

    return {
      device: this.embedder.getDevice(),
      dtype: this.embedder.getDtype(),
      embedding: this.activeSpec,
    }
  }

  async beginDocument(meta: BeginDocumentInput): Promise<void> {
    this.pausedDocs.delete(meta.documentId)
    this.cancelledDocs.delete(meta.documentId)
    this.loadedIndexes.delete(meta.documentId)

    await clearRagData(meta.documentId)

    const now = Date.now()
    const docRecord: RagDocRecord = {
      documentId: meta.documentId,
      format: meta.format,
      title: meta.title,
      author: meta.author,
      lang: meta.lang,
      status: 'extracting',
      pipelineVersion: RAG_PIPELINE_VERSION,
      embedding: meta.embedding,
      units: [],
      chunkCount: 0,
      parentCount: 0,
      totalChars: 0,
      embeddedCount: 0,
      scannedPages: meta.scannedPages || [],
      ocrPages: [],
      skippedUnits: meta.skippedUnits || [],
      byteSize: 0,
      createdAt: now,
      updatedAt: now,
    }

    await putRagDoc(docRecord)
    this.activeSpec = meta.embedding
    this.chunkers.set(meta.documentId, new IncrementalChunker(meta.documentId, meta.title, meta.format))
    this.onEvent({ type: 'status', documentId: meta.documentId, status: 'extracting' })
  }

  async appendBlocks(
    documentId: string,
    unit: RagUnitInput,
    blocks: Block[],
  ): Promise<{ chunksSoFar: number }> {
    if (this.cancelledDocs.has(documentId)) {
      throw new EngineError('CANCELLED', 'Indexing cancelled', false)
    }
    const chunker = this.chunkers.get(documentId)
    if (!chunker) {
      throw new EngineError('NOT_INITIALIZED', 'Document extraction not started.', false)
    }
    const chunksSoFar = chunker.appendUnit(unit, blocks)
    return { chunksSoFar }
  }

  async finishChunking(documentId: string): Promise<{ chunkCount: number }> {
    if (this.cancelledDocs.has(documentId)) {
      throw new EngineError('CANCELLED', 'Indexing cancelled', false)
    }
    const chunker = this.chunkers.get(documentId)
    const doc = await getRagDoc(documentId)
    if (!chunker || !doc) {
      throw new EngineError('NOT_INITIALIZED', 'Document extraction not started.', false)
    }

    const result = chunker.finish()
    this.chunkers.delete(documentId)

    // Store parents and chunks in batches
    const STORE_BATCH = 200
    for (let i = 0; i < result.parents.length; i += STORE_BATCH) {
      await putParents(result.parents.slice(i, i + STORE_BATCH))
    }
    for (let i = 0; i < result.chunks.length; i += STORE_BATCH) {
      await putChunks(result.chunks.slice(i, i + STORE_BATCH))
    }

    doc.units = result.units
    doc.chunkCount = result.chunks.length
    doc.parentCount = result.parents.length
    doc.totalChars = result.totalChars
    doc.byteSize = result.totalChars * 2
    doc.status = 'chunked'
    doc.updatedAt = Date.now()

    await putRagDoc(doc)
    this.onEvent({ type: 'status', documentId, status: 'chunked' })

    return { chunkCount: result.chunks.length }
  }

  async embedPending(documentId: string): Promise<void> {
    this.pausedDocs.delete(documentId)
    this.cancelledDocs.delete(documentId)

    const doc = await getRagDoc(documentId)
    if (!doc) {
      throw new EngineError('NOT_FOUND', 'Prepared document metadata not found.', false)
    }

    if (doc.chunkCount === 0) {
      doc.status = 'ready'
      doc.updatedAt = Date.now()
      await putRagDoc(doc)
      this.onEvent({ type: 'status', documentId, status: 'ready' })
      return
    }

    doc.status = 'embedding'
    doc.updatedAt = Date.now()
    await putRagDoc(doc)
    this.onEvent({ type: 'status', documentId, status: 'embedding' })

    try {
      await this.embedder.ensureLoaded(doc.embedding)
      const actualDtype = this.embedder.getDtype()
      if (doc.embedding.dtype !== actualDtype) {
        doc.embedding = { ...doc.embedding, dtype: actualDtype }
        await putRagDoc(doc)
      }

      const batchSize =
        this.embedder.getDevice() === 'webgpu' ? EMBED_BATCH_SIZE_WEBGPU : EMBED_BATCH_SIZE

      // Align resume cursor down to a VECTOR_BATCH_RECORD_SIZE boundary
      let cursor =
        Math.floor(doc.embeddedCount / VECTOR_BATCH_RECORD_SIZE) * VECTOR_BATCH_RECORD_SIZE

      while (cursor < doc.chunkCount) {
        if (this.cancelledDocs.has(documentId)) {
          await clearRagData(documentId)
          this.onEvent({ type: 'status', documentId, status: 'none' })
          return
        }

        if (this.pausedDocs.has(documentId)) {
          doc.status = 'paused'
          doc.embeddedCount = cursor
          doc.updatedAt = Date.now()
          await putRagDoc(doc)
          this.onEvent({ type: 'status', documentId, status: 'paused' })
          return
        }

        const recordEnd = Math.min(doc.chunkCount, cursor + VECTOR_BATCH_RECORD_SIZE)
        const recordChunks = await getChunksRange(documentId, cursor, recordEnd - 1)
        const recordCount = recordChunks.length
        if (recordCount === 0) break

        const recordVectors = new Float32Array(recordCount * doc.embedding.dims)
        let localOffset = 0

        while (localOffset < recordCount) {
          if (this.cancelledDocs.has(documentId) || this.pausedDocs.has(documentId)) break

          const sliceEnd = Math.min(recordCount, localOffset + batchSize)
          const subChunks = recordChunks.slice(localOffset, sliceEnd)
          const texts = subChunks.map(
            (c) => `${c.breadcrumb.join(' › ')}\n${c.text}`,
          )

          const vecs = await this.embedder.embedDocuments(texts, doc.embedding)
          recordVectors.set(vecs, localOffset * doc.embedding.dims)
          localOffset = sliceEnd

          this.onEvent({
            type: 'progress',
            documentId,
            stage: 'embedding',
            done: cursor + localOffset,
            total: doc.chunkCount,
          })
        }

        if (this.cancelledDocs.has(documentId)) {
          await clearRagData(documentId)
          this.onEvent({ type: 'status', documentId, status: 'none' })
          return
        }

        if (this.pausedDocs.has(documentId)) {
          doc.status = 'paused'
          doc.embeddedCount = cursor
          doc.updatedAt = Date.now()
          await putRagDoc(doc)
          this.onEvent({ type: 'status', documentId, status: 'paused' })
          return
        }

        const batchIndex = Math.floor(cursor / VECTOR_BATCH_RECORD_SIZE)
        const newEmbeddedCount = cursor + recordCount
        await putVectorBatch(
          {
            documentId,
            batchIndex,
            firstOrdinal: cursor,
            count: recordCount,
            dims: doc.embedding.dims,
            vectors: recordVectors.buffer,
          },
          newEmbeddedCount,
        )

        cursor = newEmbeddedCount
      }

      const finalDoc = await getRagDoc(documentId)
      if (finalDoc) {
        finalDoc.status = 'ready'
        finalDoc.embeddedCount = finalDoc.chunkCount
        finalDoc.error = undefined
        finalDoc.updatedAt = Date.now()
        await putRagDoc(finalDoc)
      }
      this.loadedIndexes.delete(documentId)
      this.onEvent({ type: 'status', documentId, status: 'ready' })
    } catch (err) {
      const detail =
        err instanceof Error && err.message && err.message !== 'Embedding failed.'
          ? `: ${err.message}`
          : ''
      const engineErr =
        err instanceof EngineError
          ? err
          : new EngineError('EMBED_BACKEND_FAILED', `Embedding failed${detail}.`, true, err)
      const latest = await getRagDoc(documentId)
      if (latest) {
        latest.status = 'failed'
        latest.error = {
          code: engineErr.code,
          message: engineErr.message,
          at: Date.now(),
        }
        latest.updatedAt = Date.now()
        await putRagDoc(latest)
      }
      this.onEvent({ type: 'status', documentId, status: 'failed' })
      this.onEvent({
        type: 'error',
        documentId,
        code: engineErr.code,
        message: engineErr.message,
      })
      throw engineErr
    }
  }

  async pause(documentId: string): Promise<void> {
    this.pausedDocs.add(documentId)
  }

  async cancel(documentId: string): Promise<void> {
    this.cancelledDocs.add(documentId)
    this.chunkers.delete(documentId)
    this.loadedIndexes.delete(documentId)
    await clearRagData(documentId)
    this.onEvent({ type: 'status', documentId, status: 'none' })
  }

  async deleteIndex(documentId: string): Promise<void> {
    this.loadedIndexes.delete(documentId)
    this.chunkers.delete(documentId)
    await clearRagData(documentId)
    this.onEvent({ type: 'status', documentId, status: 'none' })
  }

  private evictLruIfNeeded(): void {
    const totalVectors = () => {
      let sum = 0
      for (const entry of this.loadedIndexes.values()) {
        sum += entry.shard?.count ?? 0
      }
      return sum
    }

    while (
      this.loadedIndexes.size > MAX_LOADED_DOCS ||
      (this.loadedIndexes.size > 1 && totalVectors() > MAX_LOADED_VECTORS)
    ) {
      let oldestKey: string | null = null
      let oldestTime = Infinity
      for (const [k, v] of this.loadedIndexes.entries()) {
        if (v.lastUsedAt < oldestTime) {
          oldestTime = v.lastUsedAt
          oldestKey = k
        }
      }
      if (!oldestKey) break
      this.loadedIndexes.delete(oldestKey)
    }
  }

  async loadIndex(documentIds: string[]): Promise<void> {
    for (const documentId of documentIds) {
      const existing = this.loadedIndexes.get(documentId)
      if (existing) {
        existing.lastUsedAt = Date.now()
        continue
      }

      const doc = await getRagDoc(documentId)
      if (!doc) continue

      if (doc.pipelineVersion !== RAG_PIPELINE_VERSION || doc.embedding.modelId !== this.activeSpec.modelId) {
        if (doc.status === 'ready') {
          doc.status = 'outdated'
          await putRagDoc(doc)
        }
      }

      const chunks = await getAllChunks(documentId)
      if (chunks.length !== doc.chunkCount) {
        throw new EngineError('INDEX_CORRUPT', "This book's index is damaged. Rebuild?", false)
      }

      let shard: VectorShard | null = null
      if (doc.status !== 'outdated') {
        const batches = await getVectorBatches(documentId)
        const totalVecs = batches.reduce((s, b) => s + b.count, 0)
        if (totalVecs !== doc.chunkCount || batches.some((b) => b.dims !== doc.embedding.dims)) {
          throw new EngineError('INDEX_CORRUPT', "This book's index is damaged. Rebuild?", false)
        }
        shard = concatVectorBatches(documentId, batches, doc.embedding.dims)
      }

      const lexical = buildLexicalIndexForChunks(chunks, doc.lang)
      this.loadedIndexes.set(documentId, {
        doc,
        shard,
        lexical,
        lastUsedAt: Date.now(),
      })
      this.evictLruIfNeeded()
    }
  }

  async search(req: SearchRequest): Promise<SearchResult> {
    await this.loadIndex(req.documentIds)

    return runHybridRetrieval(req, {
      getDocRecord: async (docId) => {
        const loaded = this.loadedIndexes.get(docId)
        if (loaded) {
          loaded.lastUsedAt = Date.now()
          return loaded.doc
        }
        return getRagDoc(docId)
      },
      getVectorsFor: async (docId) => this.loadedIndexes.get(docId)?.shard ?? null,
      getLexicalFor: async (docId) => this.loadedIndexes.get(docId)?.lexical ?? null,
      getPassages: async (docId, fromOrd, toOrd) => getChunksRange(docId, fromOrd, toOrd),
      getParent: async (docId, parentOrd) => this.getParentRecord(docId, parentOrd),
      embedQuery: async (text) => {
        try {
          return await this.embedder.embedQuery(text, this.activeSpec)
        } catch {
          // Graceful degradation: allow lexical-only search if embedding model offline/failed
          return null
        }
      },
    })
  }

  private async getParentRecord(
    documentId: string,
    parentOrdinal: number,
  ): Promise<RagParentRecord | null> {
    const db = await getDB()
    return new Promise((resolve, reject) => {
      const tx = db.transaction([RAG_STORES.PARENTS], 'readonly')
      const req = tx.objectStore(RAG_STORES.PARENTS).get(`${documentId}:p:${parentOrdinal}`)
      req.onsuccess = () => resolve((req.result as RagParentRecord | undefined) ?? null)
      req.onerror = () => reject(req.error)
    })
  }

  async embedQuery(text: string): Promise<Float32Array> {
    return this.embedder.embedQuery(text, this.activeSpec)
  }

  async getPassages(
    documentId: string,
    fromOrdinal: number,
    toOrdinal: number,
  ): Promise<RagChunkRecord[]> {
    return getChunksRange(documentId, fromOrdinal, toOrdinal)
  }

  async getStatus(documentId: string): Promise<RagDocRecord | null> {
    return getRagDoc(documentId)
  }

  async setEmbeddingSpec(spec: EmbeddingSpec): Promise<void> {
    const changed = this.activeSpec.modelId !== spec.modelId
    this.activeSpec = spec
    if (changed) {
      await this.embedder.dispose()
      this.loadedIndexes.clear()
      const all = await getAllRagDocs()
      for (const doc of all) {
        if (doc.embedding.modelId !== spec.modelId && doc.status === 'ready') {
          doc.status = 'outdated'
          doc.updatedAt = Date.now()
          await putRagDoc(doc)
        }
      }
    }
  }

  async clearModelCache(): Promise<void> {
    await this.embedder.clearCache()
  }

  async dispose(): Promise<void> {
    this.loadedIndexes.clear()
    this.chunkers.clear()
    await this.embedder.dispose()
  }
}
