/**
 * WebLLM on-device ChatAdapter for BunKai Ask.
 * Uses the shared LocalEngineManager so Word Helper and Ask share one worker.
 */

import { localEngineManager } from '../../services/localEngineManager.ts'
import { ProviderError } from './errors.ts'
import type { ProviderConfig } from './settings.ts'
import type {
  AdapterCallContext,
  ChatAdapter,
  ChatDelta,
  ChatRequest,
  TestResult,
} from './types.ts'

export function createWebLlmAdapter(): ChatAdapter {
  async function* streamChat(
    req: ChatRequest,
    signal: AbortSignal,
    ctx: AdapterCallContext,
  ): AsyncIterable<ChatDelta> {
    const gpu = await localEngineManager.checkWebGPUSupport()
    if (!gpu.supported) {
      throw new ProviderError({
        code: 'WEBGPU_UNAVAILABLE',
        message: gpu.reason || 'WebGPU is unavailable on this device.',
        providerId: ctx.provider.id,
        retryable: false,
      })
    }

    const release = await localEngineManager.acquireTurn()
    const onAbort = () => {
      void localEngineManager.interrupt()
    }
    signal.addEventListener('abort', onAbort, { once: true })

    try {
      if (signal.aborted) {
        throw new ProviderError({
          code: 'ABORTED',
          message: 'Request cancelled.',
          providerId: ctx.provider.id,
          retryable: false,
        })
      }

      let engine
      try {
        engine = await localEngineManager.getEngine(req.model)
      } catch (err) {
        throw new ProviderError({
          code: 'LOCAL_MODEL_LOAD_FAILED',
          message:
            err instanceof Error ? err.message : 'Failed to load on-device model.',
          providerId: ctx.provider.id,
          retryable: false,
        })
      }

      const chunks = await engine.chat.completions.create({
        messages: req.messages,
        stream: true,
        stream_options: { include_usage: true },
        temperature: req.temperature,
        max_tokens: req.maxTokens,
        top_p: req.topP,
        ...(req.json ? { response_format: { type: 'json_object' } } : {}),
      })

      let finishReason: string | undefined
      let usage: { input?: number; output?: number } | undefined

      for await (const chunk of chunks) {
        if (signal.aborted) {
          await localEngineManager.interrupt()
          throw new ProviderError({
            code: 'ABORTED',
            message: 'Request cancelled.',
            providerId: ctx.provider.id,
            retryable: false,
          })
        }
        const delta = chunk.choices[0]?.delta?.content
        if (typeof delta === 'string' && delta.length > 0) {
          yield { type: 'text', text: delta }
        }
        if (chunk.choices[0]?.finish_reason) {
          finishReason = chunk.choices[0].finish_reason
        }
        if (chunk.usage) {
          usage = {
            input: chunk.usage.prompt_tokens,
            output: chunk.usage.completion_tokens,
          }
        }
      }

      yield { type: 'done', finishReason, usage }
    } finally {
      signal.removeEventListener('abort', onAbort)
      release()
    }
  }

  async function complete(
    req: ChatRequest,
    signal: AbortSignal,
    ctx: AdapterCallContext,
  ): Promise<string> {
    let out = ''
    for await (const delta of streamChat(req, signal, ctx)) {
      if (delta.type === 'text') out += delta.text
    }
    return out
  }

  async function testConnection(
    cfg: ProviderConfig,
    _apiKey: string | null,
    _signal: AbortSignal,
  ): Promise<TestResult> {
    const gpu = await localEngineManager.checkWebGPUSupport()
    if (!gpu.supported) {
      return {
        ok: false,
        message: gpu.reason || 'WebGPU is unavailable on this device.',
      }
    }
    const modelId = cfg.modelId ?? 'Llama-3.2-1B-Instruct-q4f16_1-MLC'
    const cached = await localEngineManager.isCached(modelId)
    return {
      ok: true,
      message: cached
        ? `WebGPU ready (${modelId} cached on device).`
        : `WebGPU ready (${modelId} will download on first use).`,
    }
  }

  return {
    id: 'webllm',
    streamChat,
    complete,
    testConnection,
  }
}

export const webllmAdapter = createWebLlmAdapter()
