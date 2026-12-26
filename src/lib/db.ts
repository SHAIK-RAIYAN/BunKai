import type { DocumentMetadata, ReadingProgress, StoredDocument } from '../types'
import type { ChatMessageRecord } from '../rag/types.ts'
import { get as idbGet, del as idbDel } from 'idb-keyval'
import { computeDocumentFingerprint } from './fingerprint.ts'
import { RAG_STORES, upgradeRagStores } from '../rag/db/migrations.ts'

const DB_NAME = 'bunkai_storage'
const DB_VERSION = 2
const STORE_DOCS = 'documents'
const STORE_PROGRESS = 'progress'

let dbPromise: Promise<IDBDatabase> | null = null

export function resetDBConnection(): void {
  dbPromise = null
}

export function formatIndexedDbError(err: unknown, fallback: string): Error {
  if (err && typeof err === 'object') {
    const name = 'name' in err ? String((err as { name: unknown }).name) : ''
    const message = 'message' in err ? String((err as { message: unknown }).message) : ''
    if (name === 'QuotaExceededError' || /quota/i.test(message)) {
      return new Error('Browser storage is full. Remove an old book in Library and try again.')
    }
    if (name === 'NotReadableError') {
      return new Error('Could not read this file from your device. Save a local copy and try importing again.')
    }
    if (name === 'DataCloneError') {
      return new Error('Your browser could not store this file handle directly. Try saving the book to local storage first.')
    }
    if (name === 'VersionError') {
      return new Error('A newer BunKai database already exists. Refresh this page to sync storage.')
    }
    if (message && message !== 'undefined') {
      return err instanceof Error ? err : new Error(message)
    }
  }
  return err instanceof Error ? err : new Error(fallback)
}

export function getDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise

  if (typeof indexedDB === 'undefined') {
    return Promise.reject(
      new Error('Browser storage (IndexedDB) is unavailable in this browsing mode.'),
    )
  }

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    let settled = false
    let blockedTimer: ReturnType<typeof setTimeout> | null = null

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result

      // 1. Documents store
      if (!db.objectStoreNames.contains(STORE_DOCS)) {
        const docStore = db.createObjectStore(STORE_DOCS, { keyPath: 'metadata.id' })
        docStore.createIndex('format', 'metadata.format', { unique: false })
        docStore.createIndex('lastOpenedAt', 'metadata.lastOpenedAt', { unique: false })
      }

      // 2. Reading progress store
      if (!db.objectStoreNames.contains(STORE_PROGRESS)) {
        const progStore = db.createObjectStore(STORE_PROGRESS, { keyPath: 'documentId' })
        progStore.createIndex('lastUpdated', 'lastUpdated', { unique: false })
      }

      // 3. RAG v2 stores (additive & idempotent)
      upgradeRagStores(db, event.oldVersion)
    }

    request.onsuccess = () => {
      settled = true
      if (blockedTimer) clearTimeout(blockedTimer)
      const db = request.result
      db.onversionchange = () => {
        db.close()
        dbPromise = null
      }
      resolve(db)
    }
    request.onerror = () => {
      settled = true
      if (blockedTimer) clearTimeout(blockedTimer)
      dbPromise = null
      reject(formatIndexedDbError(request.error, 'Could not open local browser storage.'))
    }
    request.onblocked = () => {
      console.warn('BunKai IndexedDB upgrade blocked by open tabs.')
      if (!blockedTimer) {
        blockedTimer = setTimeout(() => {
          if (!settled) {
            dbPromise = null
            reject(
              new Error(
                'Browser storage is busy in another BunKai tab. Close other BunKai tabs and try again.',
              ),
            )
          }
        }, 4000)
      }
    }
  })

  return dbPromise
}

function putDocumentOnce(db: IDBDatabase, doc: StoredDocument): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction([STORE_DOCS], 'readwrite')
      const store = tx.objectStore(STORE_DOCS)
      const request = store.put(doc)

      let settled = false
      const fail = (err: unknown) => {
        if (settled) return
        settled = true
        reject(err)
      }

      request.onerror = () => fail(request.error || tx.error)
      tx.onerror = () => fail(tx.error || request.error)
      tx.onabort = () => fail(tx.error || request.error || new DOMException('Transaction aborted', 'AbortError'))
      tx.oncomplete = () => {
        if (settled) return
        settled = true
        resolve()
      }
    } catch (err) {
      reject(err)
    }
  })
}

/**
 * Saves a document record to IndexedDB. Handles QuotaExceededError and transient File handles.
 */
export async function saveDocumentRecord(doc: StoredDocument): Promise<void> {
  const db = await getDB()
  try {
    await putDocumentOnce(db, doc)
  } catch (err) {
    const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : ''
    if (name === 'DataCloneError' || name === 'NotReadableError') {
      // Materialize File/Blob bytes when the browser cannot persist an OS file handle directly
      const buf = await doc.fileBlob.arrayBuffer()
      const clonedBlob = new Blob([buf], {
        type:
          doc.fileBlob.type ||
          (doc.metadata.format === 'pdf' ? 'application/pdf' : 'application/epub+zip'),
      })
      try {
        await putDocumentOnce(db, { ...doc, fileBlob: clonedBlob })
        return
      } catch (retryErr) {
        throw formatIndexedDbError(retryErr, 'Failed to save document to browser storage.')
      }
    }
    throw formatIndexedDbError(err, 'Failed to save document to browser storage.')
  }
}

/**
 * Retrieves a single stored document (metadata + fileBlob) by fingerprint ID.
 */
export async function getDocumentRecord(id: string): Promise<StoredDocument | null> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_DOCS], 'readonly')
    const store = tx.objectStore(STORE_DOCS)
    const request = store.get(id)

    request.onsuccess = () => resolve(request.result || null)
    request.onerror = () => reject(request.error)
  })
}

/**
 * Returns a list of all saved document metadata sorted by lastOpenedAt descending.
 */
export async function getAllDocumentMetadata(): Promise<DocumentMetadata[]> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_DOCS], 'readonly')
    const store = tx.objectStore(STORE_DOCS)
    const request = store.getAll()

    request.onsuccess = () => {
      const docs: StoredDocument[] = request.result || []
      const metadatas = docs.map((d) => d.metadata)
      metadatas.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
      resolve(metadatas)
    }
    request.onerror = () => reject(request.error)
  })
}

/**
 * Updates metadata for a document (e.g. title, author, coverUrl, lastOpenedAt).
 */
export async function updateDocumentMetadata(id: string, updates: Partial<DocumentMetadata>): Promise<void> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_DOCS], 'readwrite')
    const store = tx.objectStore(STORE_DOCS)
    const getReq = store.get(id)

    getReq.onsuccess = () => {
      const doc: StoredDocument | undefined = getReq.result
      if (!doc) {
        resolve()
        return
      }
      doc.metadata = { ...doc.metadata, ...updates }
      const putReq = store.put(doc)
      putReq.onsuccess = () => resolve()
      putReq.onerror = () => reject(putReq.error)
    }
    getReq.onerror = () => reject(getReq.error)
  })
}

function deleteByIndex(index: IDBIndex, key: IDBValidKey): void {
  const req = index.openCursor(IDBKeyRange.only(key))
  req.onsuccess = () => {
    const cursor = req.result
    if (cursor) {
      cursor.delete()
      cursor.continue()
    }
  }
}

/**
 * Deletes a document, its associated reading progress, and all RAG/chat records in one transaction.
 */
export async function deleteDocumentRecord(id: string): Promise<void> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const storeNames = [
      STORE_DOCS,
      STORE_PROGRESS,
      RAG_STORES.DOCS,
      RAG_STORES.PARENTS,
      RAG_STORES.CHUNKS,
      RAG_STORES.VECTORS,
      RAG_STORES.SUMMARIES,
      RAG_STORES.THREADS,
      RAG_STORES.MESSAGES,
    ].filter((name) => db.objectStoreNames.contains(name))

    const tx = db.transaction(storeNames, 'readwrite')
    tx.objectStore(STORE_DOCS).delete(id)
    tx.objectStore(STORE_PROGRESS).delete(id)

    if (db.objectStoreNames.contains(RAG_STORES.DOCS)) {
      tx.objectStore(RAG_STORES.DOCS).delete(id)
    }
    if (db.objectStoreNames.contains(RAG_STORES.PARENTS)) {
      deleteByIndex(tx.objectStore(RAG_STORES.PARENTS).index('documentId'), id)
    }
    if (db.objectStoreNames.contains(RAG_STORES.CHUNKS)) {
      deleteByIndex(tx.objectStore(RAG_STORES.CHUNKS).index('documentId'), id)
    }
    if (db.objectStoreNames.contains(RAG_STORES.VECTORS)) {
      deleteByIndex(tx.objectStore(RAG_STORES.VECTORS).index('documentId'), id)
    }
    if (db.objectStoreNames.contains(RAG_STORES.SUMMARIES)) {
      deleteByIndex(tx.objectStore(RAG_STORES.SUMMARIES).index('documentId'), id)
    }

    if (
      db.objectStoreNames.contains(RAG_STORES.THREADS) &&
      db.objectStoreNames.contains(RAG_STORES.MESSAGES)
    ) {
      const threadStore = tx.objectStore(RAG_STORES.THREADS)
      const msgStore = tx.objectStore(RAG_STORES.MESSAGES)

      // Delete per-book threads and their messages
      const threadReq = threadStore.index('documentKey').openCursor(IDBKeyRange.only(id))
      threadReq.onsuccess = () => {
        const cursor = threadReq.result
        if (cursor) {
          const threadId = cursor.primaryKey
          deleteByIndex(msgStore.index('threadId'), threadId)
          cursor.delete()
          cursor.continue()
        }
      }

      // Drop documentId from library-scoped messages' scope.documentIds
      const libReq = threadStore.index('documentKey').openCursor(IDBKeyRange.only('library'))
      libReq.onsuccess = () => {
        const cursor = libReq.result
        if (cursor) {
          const threadId = cursor.primaryKey
          const msgCursorReq = msgStore.index('threadId').openCursor(IDBKeyRange.only(threadId))
          msgCursorReq.onsuccess = () => {
            const msgCursor = msgCursorReq.result
            if (msgCursor) {
              const msg = msgCursor.value as ChatMessageRecord
              if (msg.scope?.kind === 'library' && msg.scope.documentIds.includes(id)) {
                msg.scope = {
                  kind: 'library',
                  documentIds: msg.scope.documentIds.filter((docId) => docId !== id),
                }
                msgCursor.update(msg)
              }
              msgCursor.continue()
            }
          }
          cursor.continue()
        }
      }
    }

    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

/**
 * Saves reading progress for a specific document.
 */
export async function saveReadingProgressRecord(progress: ReadingProgress): Promise<void> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_PROGRESS], 'readwrite')
    const store = tx.objectStore(STORE_PROGRESS)
    const request = store.put(progress)

    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
  })
}

/**
 * Retrieves reading progress for a specific document.
 */
export async function getReadingProgressRecord(documentId: string): Promise<ReadingProgress | null> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_PROGRESS], 'readonly')
    const store = tx.objectStore(STORE_PROGRESS)
    const request = store.get(documentId)

    request.onsuccess = () => resolve(request.result || null)
    request.onerror = () => reject(request.error)
  })
}

/**
 * Migrates legacy `bunkai_book` from idb-keyval if it exists from earlier version.
 */
export async function checkAndMigrateLegacyBook(): Promise<DocumentMetadata | null> {
  try {
    const legacyBook = await idbGet<{ file: ArrayBuffer; metadata: { title: string; author: string } }>('bunkai_book')
    if (legacyBook && legacyBook.file) {
      const blob = new Blob([legacyBook.file], { type: 'application/epub+zip' })
      const fingerprint = await computeDocumentFingerprint(blob)

      const metadata: DocumentMetadata = {
        id: fingerprint,
        title: legacyBook.metadata?.title || 'Untitled',
        author: legacyBook.metadata?.author || 'Unknown Author',
        format: 'epub',
        fileSize: blob.size,
        createdAt: Date.now(),
        lastOpenedAt: Date.now(),
      }

      await saveDocumentRecord({ metadata, fileBlob: blob })

      // Migrate legacy reading position if any
      const legacyCfi = localStorage.getItem('bunkai_reading_position')
      const legacyHref = localStorage.getItem('bunkai_last_chapter')
      if (legacyCfi || legacyHref) {
        await saveReadingProgressRecord({
          documentId: fingerprint,
          format: 'epub',
          percentage: 0,
          epubCfi: legacyCfi || undefined,
          epubHref: legacyHref || undefined,
          lastUpdated: Date.now(),
        })
      }

      // Remove legacy key after successful migration
      await idbDel('bunkai_book')
      return metadata
    }
  } catch (err) {
    console.warn('Legacy migration check encountered an error:', err)
  }
  return null
}

/**
 * Storage quota helper.
 */
export async function getStorageQuotaEstimate(): Promise<{ usedBytes: number; quotaBytes: number; percentUsed: number } | null> {
  if (navigator.storage && navigator.storage.estimate) {
    try {
      const estimate = await navigator.storage.estimate()
      const usedBytes = estimate.usage || 0
      const quotaBytes = estimate.quota || 0
      const percentUsed = quotaBytes > 0 ? (usedBytes / quotaBytes) * 100 : 0
      return { usedBytes, quotaBytes, percentUsed }
    } catch {
      return null
    }
  }
  return null
}

