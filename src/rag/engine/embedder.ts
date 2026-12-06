/**
 * Transformers.js 4.3.2 embedding pipeline wrapper (worker side).
 * Supports WebGPU with automatic fallback to single-threaded/SIMD WASM,
 * model-download progress events, and post-load vector sanity check.
 * Normative rules: RETRIEVAL_AND_GENERATION.md §1, SYSTEM_ARCHITECTURE.md §10.
 */

import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers'
import { EngineError, type EmbeddingSpec, type EngineEvent } from '../types.ts'
import { l2Normalize } from './vectorIndex.ts'

export class RagEmbedder {
  private extractor: FeatureExtractionPipeline | null = null
  private currentSpec: EmbeddingSpec | null = null
  private activeDevice: 'webgpu' | 'wasm' = 'wasm'
  private activeDtype: 'q8' | 'fp16' | 'fp32' = 'q8'
  private wasmPaths = '/ort/'
  private preferWebGPU = true
  private onEvent?: (e: EngineEvent) => void

  configure(opts: {
    wasmPaths: string
    preferWebGPU: boolean
    onEvent?: (e: EngineEvent) => void
  }): void {
    this.wasmPaths = opts.wasmPaths
    this.preferWebGPU = opts.preferWebGPU
    this.onEvent = opts.onEvent

    env.allowLocalModels = false
    env.useBrowserCache = true
    if (env.backends?.onnx?.wasm) {
      env.backends.onnx.wasm.wasmPaths = this.wasmPaths
    }
  }

  getDevice(): 'webgpu' | 'wasm' {
    return this.activeDevice
  }

  getDtype(): 'q8' | 'fp16' | 'fp32' {
    return this.activeDtype
  }

  private async detectWebGpuF16(): Promise<{ available: boolean; shaderF16: boolean }> {
    if (!this.preferWebGPU) return { available: false, shaderF16: false }
    try {
      const gpu = (navigator as Navigator & {
        gpu?: { requestAdapter: () => Promise<{ features?: { has: (f: string) => boolean } } | null> }
      }).gpu
      if (!gpu) return { available: false, shaderF16: false }
      const adapter = await gpu.requestAdapter()
      if (!adapter) return { available: false, shaderF16: false }
      return { available: true, shaderF16: Boolean(adapter.features?.has('shader-f16')) }
    } catch {
      return { available: false, shaderF16: false }
    }
  }

  async ensureLoaded(spec: EmbeddingSpec): Promise<void> {
    if (this.extractor && this.currentSpec?.modelId === spec.modelId) {
      return
    }

    await this.dispose()

    const gpu = await this.detectWebGpuF16()
    if (gpu.available) {
      const gpuDtype: 'fp16' | 'fp32' = gpu.shaderF16 ? 'fp16' : 'fp32'
      try {
        await this.loadWithBackend(spec, 'webgpu', gpuDtype)
        return
      } catch (err) {
        console.warn('WebGPU embedder failed, falling back to WASM:', err)
        await this.dispose()
      }
    }

    await this.loadWithBackend(spec, 'wasm', 'q8')
  }

  private async loadWithBackend(
    spec: EmbeddingSpec,
    device: 'webgpu' | 'wasm',
    dtype: 'q8' | 'fp16' | 'fp32',
  ): Promise<void> {
    let ext: FeatureExtractionPipeline
    try {
      ext = await pipeline('feature-extraction', spec.modelId, {
        device,
        dtype,
        progress_callback: (p) => {
          const info = p as { loaded?: number; total?: number }
          if (typeof info.loaded === 'number') {
            this.onEvent?.({
              type: 'model-download',
              modelId: spec.modelId,
              loadedBytes: info.loaded,
              totalBytes: typeof info.total === 'number' ? info.total : undefined,
            })
          }
        },
      })
    } catch (err) {
      if (device === 'webgpu') {
        throw err
      }
      throw new EngineError(
        'MODEL_DOWNLOAD_FAILED',
        "Couldn't download the search model. Check your connection.",
        true,
        err,
      )
    }

    // Sanity check: embed "hello world" twice -> identical length dims and ||v|| ~= 1 +/- 1e-3
    try {
      const a = await this.runExtractor(ext, [spec.queryPrefix + 'hello world'], spec)
      const b = await this.runExtractor(ext, [spec.queryPrefix + 'hello world'], spec)
      if (a.length !== spec.dims || b.length !== spec.dims) {
        throw new Error(`Expected ${spec.dims} dims, got ${a.length}`)
      }
      let normSq = 0
      for (let i = 0; i < a.length; i++) {
        normSq += a[i] * a[i]
        if (Math.abs(a[i] - b[i]) > 1e-4) {
          throw new Error('Non-deterministic embedding sanity check output')
        }
      }
      const norm = Math.sqrt(normSq)
      if (Math.abs(norm - 1) > 1e-3) {
        throw new Error(`Unexpected vector norm ${norm}`)
      }
    } catch (err) {
      try {
        await ext.dispose()
      } catch {
        // Ignore
      }
      if (device === 'webgpu') {
        throw err
      }
      throw new EngineError(
        'EMBED_BACKEND_FAILED',
        'Could not initialize the local embedding runtime.',
        true,
        err,
      )
    }

    this.extractor = ext
    this.currentSpec = spec
    this.activeDevice = device
    this.activeDtype = dtype
    this.onEvent?.({ type: 'backend', device, dtype })
  }

  private async runExtractor(
    ext: FeatureExtractionPipeline,
    texts: string[],
    spec: EmbeddingSpec,
  ): Promise<Float32Array> {
    const out = await ext(texts, { pooling: spec.pooling, normalize: true })
    const raw = out.data as Float32Array
    // Ensure clean L2-normalized Float32Array copy
    const result = new Float32Array(texts.length * spec.dims)
    for (let i = 0; i < texts.length; i++) {
      const slice = raw.subarray(i * spec.dims, (i + 1) * spec.dims)
      result.set(l2Normalize(slice), i * spec.dims)
    }
    return result
  }

  async embedDocuments(texts: string[], spec: EmbeddingSpec): Promise<Float32Array> {
    await this.ensureLoaded(spec)
    const prefixed = texts.map((t) => spec.docPrefix + t)
    try {
      return await this.runExtractor(this.extractor!, prefixed, spec)
    } catch (err) {
      if (this.activeDevice === 'webgpu') {
        await this.dispose()
        await this.loadWithBackend(spec, 'wasm', 'q8')
        return await this.runExtractor(this.extractor!, prefixed, spec)
      }
      throw new EngineError('EMBED_BACKEND_FAILED', 'Embedding failed.', true, err)
    }
  }

  async embedQuery(query: string, spec: EmbeddingSpec): Promise<Float32Array> {
    await this.ensureLoaded(spec)
    const prefixed = [spec.queryPrefix + query]
    try {
      return await this.runExtractor(this.extractor!, prefixed, spec)
    } catch (err) {
      if (this.activeDevice === 'webgpu') {
        await this.dispose()
        await this.loadWithBackend(spec, 'wasm', 'q8')
        return await this.runExtractor(this.extractor!, prefixed, spec)
      }
      throw new EngineError('EMBED_BACKEND_FAILED', 'Query embedding failed.', true, err)
    }
  }

  async clearCache(): Promise<void> {
    if (typeof caches !== 'undefined') {
      await caches.delete('transformers-cache')
    }
  }

  async dispose(): Promise<void> {
    if (this.extractor) {
      try {
        await this.extractor.dispose()
      } catch {
        // Ignore dispose errors
      }
      this.extractor = null
    }
    this.currentSpec = null
  }
}
