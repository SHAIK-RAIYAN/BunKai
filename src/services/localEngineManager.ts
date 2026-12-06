/**
 * Shared singleton WebLLM Worker & Engine lifecycle manager.
 * Coordinates model loading, switching (reload with context_window_size: 4096),
 * and serialized generation between Word Helper and BunKai Ask.
 * Normative rules: MODEL_PROVIDER_SYSTEM.md §5 & REPOSITORY_AUDIT.md.
 */

import {
  CreateWebWorkerMLCEngine,
  hasModelInCache,
  type InitProgressReport,
  type WebWorkerMLCEngine,
} from '@mlc-ai/web-llm'

export interface EngineProgress {
  text: string
  progress: number
  timeElapsed?: number
}

export const WEBLLM_CONTEXT_WINDOW = 4096

class LocalEngineManager {
  private worker: Worker | null = null
  private engine: WebWorkerMLCEngine | null = null
  private activeModelId: string | null = null
  private initPromise: Promise<WebWorkerMLCEngine> | null = null
  private progressListener: ((p: EngineProgress) => void) | null = null
  private queueTail: Promise<void> = Promise.resolve()

  async checkWebGPUSupport(): Promise<{ supported: boolean; reason?: string }> {
    if (typeof navigator === 'undefined' || !('gpu' in navigator)) {
      return {
        supported: false,
        reason: 'WebGPU is not supported in this browser.',
      }
    }
    try {
      const adapter = await navigator.gpu.requestAdapter()
      if (!adapter) {
        return {
          supported: false,
          reason: 'No compatible WebGPU graphics adapter found on your hardware.',
        }
      }
      return { supported: true }
    } catch {
      return {
        supported: false,
        reason: 'Could not access WebGPU hardware adapter.',
      }
    }
  }

  async isCached(modelId: string): Promise<boolean> {
    try {
      return await hasModelInCache(modelId)
    } catch {
      return false
    }
  }

  isReady(): boolean {
    return this.engine !== null
  }

  getActiveModelId(): string | null {
    return this.activeModelId
  }

  async getEngine(
    modelId: string,
    onProgress?: (progress: EngineProgress) => void,
  ): Promise<WebWorkerMLCEngine> {
    if (onProgress) {
      this.progressListener = onProgress
    }

    if (this.engine && this.activeModelId === modelId) {
      return this.engine
    }

    if (this.initPromise) {
      await this.initPromise
      if (this.engine && this.activeModelId === modelId) {
        return this.engine
      }
    }

    const gpuCheck = await this.checkWebGPUSupport()
    if (!gpuCheck.supported) {
      throw new Error(gpuCheck.reason || 'WebGPU is not supported on this device.')
    }

    this.initPromise = (async () => {
      try {
        if (this.engine && this.worker) {
          await this.engine.reload(modelId, {
            context_window_size: WEBLLM_CONTEXT_WINDOW,
          })
          this.activeModelId = modelId
          return this.engine
        }

        if (this.worker) {
          this.worker.terminate()
          this.worker = null
          this.engine = null
        }

        this.worker = new Worker(
          new URL('../workers/webLlmWorker.ts', import.meta.url),
          { type: 'module' },
        )

        const initProgressCallback = (report: InitProgressReport) => {
          this.progressListener?.({
            text: report.text,
            progress: report.progress,
            timeElapsed: report.timeElapsed,
          })
        }

        const created = await CreateWebWorkerMLCEngine(
          this.worker,
          modelId,
          { initProgressCallback },
          { context_window_size: WEBLLM_CONTEXT_WINDOW },
        )

        this.engine = created
        this.activeModelId = modelId
        return created
      } catch (err) {
        this.worker?.terminate()
        this.worker = null
        this.engine = null
        this.activeModelId = null
        throw err
      } finally {
        this.initPromise = null
      }
    })()

    return this.initPromise
  }

  /**
   * Acquires an exclusive turn for generation on the single WebLLM worker.
   * Caller MUST invoke the returned release function in a finally block.
   */
  async acquireTurn(): Promise<() => void> {
    let release!: () => void
    const next = new Promise<void>((resolve) => {
      release = resolve
    })
    const prev = this.queueTail
    this.queueTail = prev.then(() => next, () => next)
    await prev
    return release
  }

  async runExclusive<T>(
    modelId: string,
    task: (engine: WebWorkerMLCEngine) => Promise<T>,
    onProgress?: (progress: EngineProgress) => void,
  ): Promise<T> {
    const release = await this.acquireTurn()
    try {
      const engine = await this.getEngine(modelId, onProgress)
      return await task(engine)
    } finally {
      release()
    }
  }

  async interrupt(): Promise<void> {
    if (this.engine) {
      try {
        await this.engine.interruptGenerate()
      } catch {
        // Ignored if not generating
      }
    }
  }

  async unload(): Promise<void> {
    if (this.engine) {
      try {
        await this.engine.unload()
      } catch {
        // Ignore unload errors
      }
    }
    if (this.worker) {
      this.worker.terminate()
    }
    this.engine = null
    this.worker = null
    this.activeModelId = null
  }
}

export const localEngineManager = new LocalEngineManager()
