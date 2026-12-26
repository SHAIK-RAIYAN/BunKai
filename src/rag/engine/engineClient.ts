/**
 * Main-thread singleton client for the RAG Worker (Comlink proxy).
 * Handles lazy worker creation, crash recovery (re-creates once),
 * 10-minute idle disposal, and event subscription.
 * Normative rules: SYSTEM_ARCHITECTURE.md §7, §10–11.
 */

import * as Comlink from 'comlink'
import { ORT_WASM_PATHS } from '../config.ts'
import { detectCapabilities } from '../device/capabilities.ts'
import { loadAiSettings } from '../providers/settings.ts'
import type { EngineEvent, RagEngine } from '../types.ts'

type EventListener = (event: EngineEvent) => void

const IDLE_TIMEOUT_MS = 10 * 60 * 1000

class EngineClient {
  private worker: Worker | null = null
  private proxy: Comlink.Remote<RagEngine> | null = null
  private initPromise: Promise<Comlink.Remote<RagEngine>> | null = null
  private listeners = new Set<EventListener>()
  private idleTimer: ReturnType<typeof setTimeout> | null = null
  private activeOperations = 0
  private restartedAfterCrash = false

  subscribe(listener: EventListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit(event: EngineEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event)
      } catch {
        // Ignore subscriber errors
      }
    }
  }

  private resetIdleTimer(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }
    if (this.activeOperations <= 0 && this.worker) {
      this.idleTimer = setTimeout(() => {
        if (this.activeOperations <= 0) {
          void this.dispose()
        }
      }, IDLE_TIMEOUT_MS)
    }
  }

  async getEngine(): Promise<Comlink.Remote<RagEngine>> {
    this.resetIdleTimer()
    if (this.proxy) return this.proxy
    if (this.initPromise) return this.initPromise

    this.initPromise = (async () => {
      const caps = await detectCapabilities()
      const settings = loadAiSettings()
      const preferWebGPU = settings.useGpu && caps.webgpu

      const worker = new Worker(new URL('./rag.worker.ts', import.meta.url), {
        type: 'module',
      })

      worker.addEventListener('error', (err) => {
        console.error('RAG worker crashed:', err)
        this.terminateWorkerOnly()
        if (!this.restartedAfterCrash) {
          this.restartedAfterCrash = true
          this.emit({
            type: 'error',
            code: 'WORKER_CRASHED',
            message: 'Search worker restarted after an unexpected error.',
          })
        }
      })

      const remote = Comlink.wrap<RagEngine>(worker)
      await remote.init(
        {
          wasmPaths: ORT_WASM_PATHS,
          preferWebGPU,
        },
        Comlink.proxy((event: EngineEvent) => {
          this.emit(event)
        }),
      )

      this.worker = worker
      this.proxy = remote
      this.resetIdleTimer()
      return remote
    })()

    try {
      return await this.initPromise
    } finally {
      this.initPromise = null
    }
  }

  async withEngine<T>(fn: (engine: Comlink.Remote<RagEngine>) => Promise<T>): Promise<T> {
    this.activeOperations++
    if (this.idleTimer) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }
    try {
      const eng = await this.getEngine()
      return await fn(eng)
    } finally {
      this.activeOperations = Math.max(0, this.activeOperations - 1)
      this.resetIdleTimer()
    }
  }

  private terminateWorkerOnly(): void {
    if (this.proxy) {
      try {
        this.proxy[Comlink.releaseProxy]()
      } catch {
        // Ignore
      }
      this.proxy = null
    }
    if (this.worker) {
      this.worker.terminate()
      this.worker = null
    }
  }

  async dispose(): Promise<void> {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }
    if (this.proxy) {
      try {
        await this.proxy.dispose()
      } catch {
        // Ignore
      }
    }
    this.terminateWorkerOnly()
  }
}

export const engineClient = new EngineClient()
