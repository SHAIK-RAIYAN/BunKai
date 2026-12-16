/**
 * Additive, idempotent IndexedDB schema migration (v1 -> v2) for BunKai Ask RAG stores.
 * Normative schema: SYSTEM_ARCHITECTURE.md §6.2.
 */

export const RAG_STORES = {
  DOCS: 'rag_docs',
  PARENTS: 'rag_parents',
  CHUNKS: 'rag_chunks',
  VECTORS: 'rag_vectors',
  SUMMARIES: 'rag_summaries',
  THREADS: 'chat_threads',
  MESSAGES: 'chat_messages',
  SECRETS: 'ai_secrets',
} as const

export function upgradeRagStores(db: IDBDatabase, _oldVersion: number): void {
  if (!db.objectStoreNames.contains(RAG_STORES.DOCS)) {
    const docs = db.createObjectStore(RAG_STORES.DOCS, { keyPath: 'documentId' })
    docs.createIndex('status', 'status', { unique: false })
    docs.createIndex('updatedAt', 'updatedAt', { unique: false })
  }

  if (!db.objectStoreNames.contains(RAG_STORES.PARENTS)) {
    const parents = db.createObjectStore(RAG_STORES.PARENTS, { keyPath: 'id' })
    parents.createIndex('documentId', 'documentId', { unique: false })
  }

  if (!db.objectStoreNames.contains(RAG_STORES.CHUNKS)) {
    const chunks = db.createObjectStore(RAG_STORES.CHUNKS, { keyPath: 'id' })
    chunks.createIndex('documentId', 'documentId', { unique: false })
    chunks.createIndex('documentId_ordinal', ['documentId', 'ordinal'], { unique: false })
  }

  if (!db.objectStoreNames.contains(RAG_STORES.VECTORS)) {
    const vectors = db.createObjectStore(RAG_STORES.VECTORS, {
      keyPath: ['documentId', 'batchIndex'],
    })
    vectors.createIndex('documentId', 'documentId', { unique: false })
  }

  if (!db.objectStoreNames.contains(RAG_STORES.SUMMARIES)) {
    const summaries = db.createObjectStore(RAG_STORES.SUMMARIES, { keyPath: 'id' })
    summaries.createIndex('documentId', 'documentId', { unique: false })
  }

  if (!db.objectStoreNames.contains(RAG_STORES.THREADS)) {
    const threads = db.createObjectStore(RAG_STORES.THREADS, { keyPath: 'id' })
    threads.createIndex('documentKey', 'documentKey', { unique: false })
    threads.createIndex('updatedAt', 'updatedAt', { unique: false })
  }

  if (!db.objectStoreNames.contains(RAG_STORES.MESSAGES)) {
    const messages = db.createObjectStore(RAG_STORES.MESSAGES, { keyPath: 'id' })
    messages.createIndex('threadId', 'threadId', { unique: false })
    messages.createIndex('threadId_createdAt', ['threadId', 'createdAt'], { unique: false })
  }

  if (!db.objectStoreNames.contains(RAG_STORES.SECRETS)) {
    db.createObjectStore(RAG_STORES.SECRETS, { keyPath: 'providerId' })
  }
}
