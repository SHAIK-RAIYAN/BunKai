/**
 * Ingestion Controller (main thread).
 * Coordinates EPUB/PDF extraction -> RAG worker chunking & embedding,
 * multi-tab BroadcastChannel locks, pagehide pause, resume, and storage persistence.
 * Normative rules: DOCUMENT_INGESTION.md §6 & SYSTEM_ARCHITECTURE.md §11.
 */

import { EMBEDDING_PRESETS } from '../config.ts'
import { getRagDoc, putRagDoc, clearRagData } from '../db/ragDb.ts'
import { getDocumentRecord } from '../../lib/db.ts'
import { loadAiSettings, updateAiSettings } from '../providers/settings.ts'
import { detectCapabilities, getTierConfig } from '../device/capabilities.ts'
import { engineClient } from '../engine/engineClient.ts'
import { extractEpubUnits } from './epubExtractor.ts'
import { extractPdfUnits } from './pdfExtractor.ts'
import { EngineError, type EmbeddingSpec, type RagDocRecord, type RagStatus } from '../types.ts'
import type { DocumentMetadata } from '../../types/index.ts'

export interface IngestProgressSnapshot {
  documentId: string
  status: RagStatus
  stage: 'extracting' | 'chunking' | 'embedding' | 'saving' | 'idle'
  done: number
  total: number
  etaSeconds?: number
  error?: string
  lockedInOtherTab?: boolean
}

type ProgressListener = (snapshot: IngestProgressSnapshot) => void

interface TabLockInfo {
  tabId: string
  lastHeartbeat: number
}

const TAB_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab-${Math.random().toString(36).slice(2)}`

const HEARTBEAT_INTERVAL_MS = 5000
const LOCK_STALE_MS = 15000

class IngestController {
  private activeJobs = new Map<string, AbortController>()
  private snapshots = new Map<string, IngestProgressSnapshot>()
  private listeners = new Set<ProgressListener>()
  private otherTabLocks = new Map<string, TabLockInfo>()
  private channel: BroadcastChannel | null = null
  private pagehideBound = false

  constructor() {
    this.setupBroadcastChannel()
    this.setupPagehide()
  }

  private setupBroadcastChannel(): void {
    if (typeof BroadcastChannel === 'undefined') return
    this.channel = new BroadcastChannel('bunkai-rag')
    this.channel.onmessage = (event) => {
      const msg = event.data as {
        type?: 'indexing-start' | 'indexing-heartbeat' | 'indexing-finish'
        documentId?: string
        tabId?: string
      }
      if (!msg?.documentId || !msg.tabId || msg.tabId === TAB_ID) return

      if (msg.type === 'indexing-start' || msg.type === 'indexing-heartbeat') {
        this.otherTabLocks.set(msg.documentId, {
          tabId: msg.tabId,
          lastHeartbeat: Date.now(),
        })
        const cur = this.snapshots.get(msg.documentId)
        this.updateSnapshot(msg.documentId, {
          ...(cur || { status: 'embedding', stage: 'embedding', done: 0, total: 0 }),
          lockedInOtherTab: true,
        })
      } else if (msg.type === 'indexing-finish') {
        this.otherTabLocks.delete(msg.documentId)
        const cur = this.snapshots.get(msg.documentId)
        if (cur) {
          this.updateSnapshot(msg.documentId, { ...cur, lockedInOtherTab: false })
        }
      }
    }
  }

  private setupPagehide(): void {
    if (this.pagehideBound || typeof window === 'undefined') return
    this.pagehideBound = true
    window.addEventListener('pagehide', () => {
      for (const docId of this.activeJobs.keys()) {
        void this.pause(docId)
      }
    })
  }

  isLockedByOtherTab(documentId: string): boolean {
    const lock = this.otherTabLocks.get(documentId)
    if (!lock) return false
    if (Date.now() - lock.lastHeartbeat > LOCK_STALE_MS) {
      this.otherTabLocks.delete(documentId)
      return false
    }
    return true
  }

  subscribe(listener: ProgressListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot(documentId: string): IngestProgressSnapshot | undefined {
    return this.snapshots.get(documentId)
  }

  private updateSnapshot(documentId: string, partial: Omit<IngestProgressSnapshot, 'documentId'>): void {
    const full: IngestProgressSnapshot = { documentId, ...partial }
    this.snapshots.set(documentId, full)
    for (const l of this.listeners) {
      try {
        l(full)
      } catch {
        // Ignore listener errors
      }
    }
  }

  private resolveEmbeddingSpec(): EmbeddingSpec {
    const settings = loadAiSettings()
    return EMBEDDING_PRESETS[settings.embeddingPreset] || EMBEDDING_PRESETS.standard
  }

  private async requestPersistOnce(): Promise<void> {
    const settings = loadAiSettings()
    if (settings.persistRequested) return
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      try {
        await navigator.storage.persist()
      } catch {
        // Ignore
      }
    }
    updateAiSettings({ persistRequested: true })
  }

  async prepare(documentId: string): Promise<void> {
    if (this.activeJobs.has(documentId)) return
    if (this.isLockedByOtherTab(documentId)) {
      this.updateSnapshot(documentId, {
        status: 'embedding',
        stage: 'embedding',
        done: 0,
        total: 0,
        lockedInOtherTab: true,
      })
      return
    }

    const abort = new AbortController()
    this.activeJobs.set(documentId, abort)

    this.channel?.postMessage({ type: 'indexing-start', documentId, tabId: TAB_ID })
    const heartbeat = setInterval(() => {
      this.channel?.postMessage({ type: 'indexing-heartbeat', documentId, tabId: TAB_ID })
    }, HEARTBEAT_INTERVAL_MS)

    const batchTimings: number[] = []
    let lastBatchTime = performance.now()
    let lastDone = 0

    const unsubscribeEngine = engineClient.subscribe((event) => {
      if (event.type === 'progress' && event.documentId === documentId) {
        const now = performance.now()
        const deltaDone = event.done - lastDone
        if (deltaDone > 0) {
          const msPerPassage = (now - lastBatchTime) / deltaDone
          batchTimings.push(msPerPassage)
          if (batchTimings.length > 5) batchTimings.shift()
          lastBatchTime = now
          lastDone = event.done
        }
        let etaSeconds: number | undefined
        if (batchTimings.length >= 3 && event.total > event.done) {
          const avgMs = batchTimings.reduce((a, b) => a + b, 0) / batchTimings.length
          etaSeconds = Math.ceil(((event.total - event.done) * avgMs) / 1000)
        }
        this.updateSnapshot(documentId, {
          status: 'embedding',
          stage: event.stage,
          done: event.done,
          total: event.total,
          etaSeconds,
        })
      } else if (event.type === 'status' && event.documentId === documentId) {
        const cur = this.snapshots.get(documentId)
        this.updateSnapshot(documentId, {
          status: event.status,
          stage: event.status === 'ready' ? 'idle' : cur?.stage || 'idle',
          done: cur?.done || 0,
          total: cur?.total || 0,
        })
      }
    })

    try {
      const existing = await getRagDoc(documentId)
      const desiredSpec = this.resolveEmbeddingSpec()

      if (
        existing &&
        existing.status === 'ready' &&
        existing.embedding.modelId === desiredSpec.modelId
      ) {
        this.updateSnapshot(documentId, {
          status: 'ready',
          stage: 'idle',
          done: existing.chunkCount,
          total: existing.chunkCount,
        })
        return
      }

      // Resume if interrupted during embedding or paused
      if (
        existing &&
        (existing.status === 'embedding' || existing.status === 'paused' || existing.status === 'chunked') &&
        existing.embedding.modelId === desiredSpec.modelId
      ) {
        this.updateSnapshot(documentId, {
          status: 'embedding',
          stage: 'embedding',
          done: existing.embeddedCount,
          total: existing.chunkCount,
        })
        await engineClient.withEngine((eng) => eng.embedPending(documentId))
        await this.requestPersistOnce()
        return
      }

      // Fresh extraction + chunking + embedding
      const stored = await getDocumentRecord(documentId)
      if (!stored) {
        throw new EngineError('NOT_FOUND', 'Document not found in local library.', false)
      }

      this.updateSnapshot(documentId, {
        status: 'extracting',
        stage: 'extracting',
        done: 0,
        total: 1,
      })

      await engineClient.withEngine(async (eng) => {
        await eng.beginDocument({
          documentId,
          format: stored.metadata.format,
          title: stored.metadata.title,
          author: stored.metadata.author || 'Unknown Author',
          embedding: desiredSpec,
        })

        if (stored.metadata.format === 'epub') {
          const res = await extractEpubUnits(stored.metadata, stored.fileBlob, {
            signal: abort.signal,
            onUnit: async (unit, blocks, done, total) => {
              await eng.appendBlocks(documentId, unit, blocks)
              this.updateSnapshot(documentId, {
                status: 'extracting',
                stage: 'extracting',
                done,
                total,
              })
            },
          })
          // Persist title/lang/skippedUnits before finishChunking reads getRagDoc
          const doc = await getRagDoc(documentId)
          if (doc) {
            doc.title = res.title
            doc.author = res.author
            doc.lang = res.lang
            doc.skippedUnits = res.skippedUnits
            await putRagDoc(doc)
          }
        } else {
          const res = await extractPdfUnits(stored.metadata, stored.fileBlob, {
            signal: abort.signal,
            onUnit: async (unit, blocks, done, total) => {
              await eng.appendBlocks(documentId, unit, blocks)
              this.updateSnapshot(documentId, {
                status: 'extracting',
                stage: 'extracting',
                done,
                total,
              })
            },
          })
          const doc = await getRagDoc(documentId)
          if (doc) {
            doc.lang = res.lang
            doc.scannedPages = res.scannedPages
            doc.skippedUnits = res.skippedUnits
            await putRagDoc(doc)
          }
        }

        if (abort.signal.aborted) {
          await eng.cancel(documentId)
          return
        }

        const { chunkCount } = await eng.finishChunking(documentId)
        this.updateSnapshot(documentId, {
          status: 'embedding',
          stage: 'embedding',
          done: 0,
          total: chunkCount,
        })

        await eng.embedPending(documentId)
      })

      await this.requestPersistOnce()
    } catch (err) {
      if (err instanceof EngineError && err.code === 'CANCELLED') {
        this.updateSnapshot(documentId, { status: 'none', stage: 'idle', done: 0, total: 0 })
        return
      }
      const message =
        err instanceof Error && err.message
          ? err.message
          : typeof err === 'string' && err
            ? err
            : 'Preparation failed.'
      this.updateSnapshot(documentId, {
        status: 'failed',
        stage: 'idle',
        done: 0,
        total: 0,
        error: message,
      })
      throw err
    } finally {
      clearInterval(heartbeat)
      unsubscribeEngine()
      this.activeJobs.delete(documentId)
      this.channel?.postMessage({ type: 'indexing-finish', documentId, tabId: TAB_ID })
    }
  }

  async pause(documentId: string): Promise<void> {
    const abort = this.activeJobs.get(documentId)
    if (abort) {
      await engineClient.withEngine((eng) => eng.pause(documentId))
    }
  }

  async resume(documentId: string): Promise<void> {
    return this.prepare(documentId)
  }

  async cancel(documentId: string): Promise<void> {
    const abort = this.activeJobs.get(documentId)
    if (abort) {
      abort.abort()
    }
    await engineClient.withEngine((eng) => eng.cancel(documentId))
    await clearRagData(documentId)
    this.updateSnapshot(documentId, { status: 'none', stage: 'idle', done: 0, total: 0 })
  }

  async getStatus(documentId: string): Promise<RagDocRecord | null> {
    return getRagDoc(documentId)
  }

  async runOcr(documentId: string): Promise<{ ocrPages: number[]; droppedParagraphs: number }> {
    if (this.activeJobs.has(documentId)) {
      return { ocrPages: [], droppedParagraphs: 0 }
    }
    const [stored, doc] = await Promise.all([
      getDocumentRecord(documentId),
      getRagDoc(documentId),
    ])
    if (!stored?.fileBlob || !doc || doc.scannedPages.length === 0) {
      return { ocrPages: [], droppedParagraphs: 0 }
    }

    const abort = new AbortController()
    this.activeJobs.set(documentId, abort)
    const settings = loadAiSettings()
    const total = doc.scannedPages.length

    this.updateSnapshot(documentId, {
      status: 'extracting',
      stage: 'extracting',
      done: 0,
      total,
    })

    try {
      const { runPdfOcr } = await import('../ocr/ocrService.ts')
      const result = await runPdfOcr({
        documentId,
        fileBlob: stored.fileBlob,
        scannedPages: doc.scannedPages,
        languages: settings.ocr.languages,
        signal: abort.signal,
        onPageProgress: (done, t) => {
          this.updateSnapshot(documentId, {
            status: 'extracting',
            stage: 'extracting',
            done,
            total: t,
          })
        },
        onAppendPageBlocks: async (pageNumber, blocks) => {
          await engineClient.withEngine((eng) =>
            eng.appendBlocks(
              documentId,
              { index: pageNumber - 1, label: `Page ${pageNumber}` },
              blocks,
            ),
          )
        },
      })

      this.updateSnapshot(documentId, {
        status: 'embedding',
        stage: 'embedding',
        done: 0,
        total: 1,
      })

      await engineClient.withEngine(async (eng) => {
        await eng.finishChunking(documentId)
        await eng.embedPending(documentId)
      })

      this.updateSnapshot(documentId, {
        status: 'ready',
        stage: 'idle',
        done: total,
        total,
      })
      return result
    } finally {
      this.activeJobs.delete(documentId)
    }
  }

  /**
   * Auto-prepare hook (F-04): schedules preparation when idle if allowed by settings & device tier.
   */
  maybeAutoPrepare(metadata: DocumentMetadata): void {
    const settings = loadAiSettings()
    if (!settings.autoPrepare) return

    void (async () => {
      const caps = await detectCapabilities()
      const tierCfg = getTierConfig(caps.tier)
      if (!tierCfg.autoPrepareAllowed) return

      const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
      if (conn?.saveData) return

      const schedule = () => {
        void this.prepare(metadata.id).catch(() => {})
      }

      const g = globalThis as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }
      if (typeof g.requestIdleCallback === 'function') {
        g.requestIdleCallback(schedule, { timeout: 5000 })
      } else {
        setTimeout(schedule, 5000)
      }
    })()
  }
}

export const ingestController = new IngestController()
