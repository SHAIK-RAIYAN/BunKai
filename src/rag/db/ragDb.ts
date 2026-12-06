/**
 * Typed IndexedDB accessors for BunKai Ask RAG stores.
 * Worker-safe (uses global indexedDB via getDB(), no window references).
 */

import { getDB } from '../../lib/db.ts'
import { RAG_STORES } from './migrations.ts'
import {
  EngineError,
  type RagChunkRecord,
  type RagDocRecord,
  type RagParentRecord,
  type RagSummaryRecord,
  type RagVectorBatch,
} from '../types.ts'

function mapStorageError(err: unknown, fallbackMessage: string): EngineError {
  if (err instanceof EngineError) return err
  if (
    err &&
    typeof err === 'object' &&
    'name' in err &&
    (err as { name: string }).name === 'QuotaExceededError'
  ) {
    return new EngineError('STORAGE_QUOTA', 'Not enough storage to finish.', false, err)
  }
  const msg = err instanceof Error ? err.message : fallbackMessage
  return new EngineError('STORAGE_ERROR', msg, false, err)
}

function deleteByDocIndex(index: IDBIndex, documentId: string): void {
  const req = index.openCursor(IDBKeyRange.only(documentId))
  req.onsuccess = () => {
    const cursor = req.result
    if (cursor) {
      cursor.delete()
      cursor.continue()
    }
  }
}

export async function getRagDoc(documentId: string): Promise<RagDocRecord | null> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([RAG_STORES.DOCS], 'readonly')
    const req = tx.objectStore(RAG_STORES.DOCS).get(documentId)
    req.onsuccess = () => resolve((req.result as RagDocRecord | undefined) ?? null)
    req.onerror = () => reject(mapStorageError(req.error, 'Failed to read RAG document'))
  })
}

export async function getAllRagDocs(): Promise<RagDocRecord[]> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([RAG_STORES.DOCS], 'readonly')
    const req = tx.objectStore(RAG_STORES.DOCS).getAll()
    req.onsuccess = () => resolve((req.result as RagDocRecord[]) || [])
    req.onerror = () => reject(mapStorageError(req.error, 'Failed to list RAG documents'))
  })
}

export async function putRagDoc(doc: RagDocRecord): Promise<void> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction([RAG_STORES.DOCS], 'readwrite')
      tx.objectStore(RAG_STORES.DOCS).put(doc)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(mapStorageError(tx.error, 'Failed to write RAG document'))
      tx.onabort = () => reject(mapStorageError(tx.error, 'RAG document write aborted'))
    } catch (err) {
      reject(mapStorageError(err, 'Failed to write RAG document'))
    }
  })
}

export async function putParents(parents: RagParentRecord[]): Promise<void> {
  if (parents.length === 0) return
  const db = await getDB()
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction([RAG_STORES.PARENTS], 'readwrite')
      const store = tx.objectStore(RAG_STORES.PARENTS)
      for (const parent of parents) {
        store.put(parent)
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(mapStorageError(tx.error, 'Failed to write parent sections'))
      tx.onabort = () => reject(mapStorageError(tx.error, 'Parent write aborted'))
    } catch (err) {
      reject(mapStorageError(err, 'Failed to write parent sections'))
    }
  })
}

export async function putChunks(batch: RagChunkRecord[]): Promise<void> {
  if (batch.length === 0) return
  const db = await getDB()
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction([RAG_STORES.CHUNKS], 'readwrite')
      const store = tx.objectStore(RAG_STORES.CHUNKS)
      for (const chunk of batch) {
        store.put(chunk)
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(mapStorageError(tx.error, 'Failed to write chunks'))
      tx.onabort = () => reject(mapStorageError(tx.error, 'Chunk write aborted'))
    } catch (err) {
      reject(mapStorageError(err, 'Failed to write chunks'))
    }
  })
}

export async function getChunksRange(
  documentId: string,
  fromOrdinal: number,
  toOrdinal: number,
): Promise<RagChunkRecord[]> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([RAG_STORES.CHUNKS], 'readonly')
    const index = tx.objectStore(RAG_STORES.CHUNKS).index('documentId_ordinal')
    const range = IDBKeyRange.bound([documentId, fromOrdinal], [documentId, toOrdinal])
    const req = index.getAll(range)
    req.onsuccess = () => resolve((req.result as RagChunkRecord[]) || [])
    req.onerror = () => reject(mapStorageError(req.error, 'Failed to read chunk range'))
  })
}

export async function getAllChunks(documentId: string): Promise<RagChunkRecord[]> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([RAG_STORES.CHUNKS], 'readonly')
    const index = tx.objectStore(RAG_STORES.CHUNKS).index('documentId_ordinal')
    const range = IDBKeyRange.bound([documentId, 0], [documentId, Infinity])
    const req = index.getAll(range)
    req.onsuccess = () => resolve((req.result as RagChunkRecord[]) || [])
    req.onerror = () => reject(mapStorageError(req.error, 'Failed to read document chunks'))
  })
}

export async function putVectorBatch(
  batch: RagVectorBatch,
  newEmbeddedCount: number,
): Promise<void> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction([RAG_STORES.VECTORS, RAG_STORES.DOCS], 'readwrite')
      tx.objectStore(RAG_STORES.VECTORS).put(batch)

      const docsStore = tx.objectStore(RAG_STORES.DOCS)
      const getReq = docsStore.get(batch.documentId)
      getReq.onsuccess = () => {
        const doc = getReq.result as RagDocRecord | undefined
        if (doc) {
          doc.embeddedCount = newEmbeddedCount
          doc.updatedAt = Date.now()
          doc.byteSize = (doc.byteSize || 0) + batch.vectors.byteLength
          docsStore.put(doc)
        }
      }

      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(mapStorageError(tx.error, 'Failed to write vector batch'))
      tx.onabort = () => reject(mapStorageError(tx.error, 'Vector batch write aborted'))
    } catch (err) {
      reject(mapStorageError(err, 'Failed to write vector batch'))
    }
  })
}

export async function getVectorBatches(documentId: string): Promise<RagVectorBatch[]> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([RAG_STORES.VECTORS], 'readonly')
    const store = tx.objectStore(RAG_STORES.VECTORS)
    const range = IDBKeyRange.bound([documentId, 0], [documentId, Infinity])
    const req = store.getAll(range)
    req.onsuccess = () => {
      const batches = (req.result as RagVectorBatch[]) || []
      batches.sort((a, b) => a.batchIndex - b.batchIndex)
      resolve(batches)
    }
    req.onerror = () => reject(mapStorageError(req.error, 'Failed to read vector batches'))
  })
}

export async function clearRagData(documentId: string): Promise<void> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(
        [
          RAG_STORES.DOCS,
          RAG_STORES.PARENTS,
          RAG_STORES.CHUNKS,
          RAG_STORES.VECTORS,
          RAG_STORES.SUMMARIES,
        ],
        'readwrite',
      )
      tx.objectStore(RAG_STORES.DOCS).delete(documentId)
      deleteByDocIndex(tx.objectStore(RAG_STORES.PARENTS).index('documentId'), documentId)
      deleteByDocIndex(tx.objectStore(RAG_STORES.CHUNKS).index('documentId'), documentId)
      deleteByDocIndex(tx.objectStore(RAG_STORES.VECTORS).index('documentId'), documentId)
      deleteByDocIndex(tx.objectStore(RAG_STORES.SUMMARIES).index('documentId'), documentId)

      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(mapStorageError(tx.error, 'Failed to clear RAG data'))
    } catch (err) {
      reject(mapStorageError(err, 'Failed to clear RAG data'))
    }
  })
}

export async function getRagSummary(id: string): Promise<RagSummaryRecord | null> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([RAG_STORES.SUMMARIES], 'readonly')
    const req = tx.objectStore(RAG_STORES.SUMMARIES).get(id)
    req.onsuccess = () => resolve((req.result as RagSummaryRecord | undefined) ?? null)
    req.onerror = () => reject(mapStorageError(req.error, 'Failed to read cached summary'))
  })
}

export async function putRagSummary(summary: RagSummaryRecord): Promise<void> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction([RAG_STORES.SUMMARIES], 'readwrite')
      tx.objectStore(RAG_STORES.SUMMARIES).put(summary)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(mapStorageError(tx.error, 'Failed to save summary'))
      tx.onabort = () => reject(mapStorageError(tx.error, 'Summary write aborted'))
    } catch (err) {
      reject(mapStorageError(err, 'Failed to save summary'))
    }
  })
}

export async function estimateRagBytes(): Promise<number> {
  const docs = await getAllRagDocs()
  return docs.reduce((total, doc) => total + (doc.byteSize || 0), 0)
}
