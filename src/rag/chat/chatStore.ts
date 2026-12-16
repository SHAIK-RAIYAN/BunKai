/**
 * IndexedDB persistence for Ask chat threads & messages, plus Markdown export.
 * Normative rules: RETRIEVAL_AND_GENERATION.md §11.
 */

import { getDB } from '../../lib/db.ts'
import { RAG_STORES } from '../db/migrations.ts'
import type { ChatMessageRecord, ChatThreadRecord } from '../types.ts'

function truncateTitle(question: string): string {
  const clean = question.replace(/\s+/g, ' ').trim()
  if (!clean) return 'New conversation'
  return clean.length <= 80 ? clean : `${clean.slice(0, 79).trimEnd()}…`
}

export async function createThread(
  documentKey: string,
  firstQuestion: string,
): Promise<ChatThreadRecord> {
  const now = Date.now()
  const thread: ChatThreadRecord = {
    id: globalThis.crypto.randomUUID(),
    documentKey,
    title: truncateTitle(firstQuestion),
    createdAt: now,
    updatedAt: now,
    messageCount: 0,
  }
  const db = await getDB()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([RAG_STORES.THREADS], 'readwrite')
    tx.objectStore(RAG_STORES.THREADS).put(thread)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  return thread
}

export async function getThread(threadId: string): Promise<ChatThreadRecord | null> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction([RAG_STORES.THREADS], 'readonly')
    const req = tx.objectStore(RAG_STORES.THREADS).get(threadId)
    req.onsuccess = () => resolve((req.result as ChatThreadRecord | undefined) ?? null)
    req.onerror = () => reject(req.error)
  })
}

export async function listThreads(documentKey: string): Promise<ChatThreadRecord[]> {
  const db = await getDB()
  const rows = await new Promise<ChatThreadRecord[]>((resolve, reject) => {
    const tx = db.transaction([RAG_STORES.THREADS], 'readonly')
    const idx = tx.objectStore(RAG_STORES.THREADS).index('documentKey')
    const req = idx.getAll(IDBKeyRange.only(documentKey))
    req.onsuccess = () => resolve((req.result as ChatThreadRecord[]) || [])
    req.onerror = () => reject(req.error)
  })
  return rows.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function renameThread(threadId: string, title: string): Promise<void> {
  const existing = await getThread(threadId)
  if (!existing) return
  const updated: ChatThreadRecord = {
    ...existing,
    title: truncateTitle(title),
    updatedAt: Date.now(),
  }
  const db = await getDB()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([RAG_STORES.THREADS], 'readwrite')
    tx.objectStore(RAG_STORES.THREADS).put(updated)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function appendMessage(message: ChatMessageRecord): Promise<void> {
  const db = await getDB()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      [RAG_STORES.MESSAGES, RAG_STORES.THREADS],
      'readwrite',
    )
    tx.objectStore(RAG_STORES.MESSAGES).put(message)

    const threadsStore = tx.objectStore(RAG_STORES.THREADS)
    const threadReq = threadsStore.get(message.threadId)
    threadReq.onsuccess = () => {
      const thread = threadReq.result as ChatThreadRecord | undefined
      if (thread) {
        threadsStore.put({
          ...thread,
          updatedAt: Math.max(thread.updatedAt, message.createdAt),
          messageCount: thread.messageCount + 1,
        } satisfies ChatThreadRecord)
      }
    }

    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function listMessages(threadId: string): Promise<ChatMessageRecord[]> {
  const db = await getDB()
  const rows = await new Promise<ChatMessageRecord[]>((resolve, reject) => {
    const tx = db.transaction([RAG_STORES.MESSAGES], 'readonly')
    const idx = tx.objectStore(RAG_STORES.MESSAGES).index('threadId')
    const req = idx.getAll(IDBKeyRange.only(threadId))
    req.onsuccess = () => resolve((req.result as ChatMessageRecord[]) || [])
    req.onerror = () => reject(req.error)
  })
  return rows.sort((a, b) => a.createdAt - b.createdAt)
}

export async function deleteThread(threadId: string): Promise<void> {
  const db = await getDB()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      [RAG_STORES.THREADS, RAG_STORES.MESSAGES],
      'readwrite',
    )
    tx.objectStore(RAG_STORES.THREADS).delete(threadId)

    const msgIdx = tx.objectStore(RAG_STORES.MESSAGES).index('threadId')
    const cursorReq = msgIdx.openCursor(IDBKeyRange.only(threadId))
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result
      if (cursor) {
        cursor.delete()
        cursor.continue()
      }
    }

    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function countChats(): Promise<{ threads: number; messages: number }> {
  const db = await getDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      [RAG_STORES.THREADS, RAG_STORES.MESSAGES],
      'readonly',
    )
    const tReq = tx.objectStore(RAG_STORES.THREADS).count()
    const mReq = tx.objectStore(RAG_STORES.MESSAGES).count()
    let threads = 0
    let messages = 0
    tReq.onsuccess = () => {
      threads = tReq.result
    }
    mReq.onsuccess = () => {
      messages = mReq.result
    }
    tx.oncomplete = () => resolve({ threads, messages })
    tx.onerror = () => reject(tx.error)
  })
}

export async function deleteAllChats(): Promise<void> {
  const db = await getDB()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      [RAG_STORES.THREADS, RAG_STORES.MESSAGES],
      'readwrite',
    )
    tx.objectStore(RAG_STORES.THREADS).clear()
    tx.objectStore(RAG_STORES.MESSAGES).clear()
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export function exportThreadMarkdown(
  thread: ChatThreadRecord,
  messages: ChatMessageRecord[],
): string {
  const lines: string[] = [`# ${thread.title}`, '']
  for (const msg of messages) {
    const heading = msg.role === 'user' ? '## You' : '## BunKai Ask'
    lines.push(heading)
    lines.push('')
    lines.push(msg.content.trim())
    if (msg.role === 'assistant' && msg.citations && msg.citations.length > 0) {
      lines.push('')
      lines.push('Sources:')
      for (const c of msg.citations) {
        lines.push(`- [${c.n}] ${c.bookTitle} — ${c.label}`)
      }
    }
    lines.push('')
  }
  return lines.join('\n')
}
