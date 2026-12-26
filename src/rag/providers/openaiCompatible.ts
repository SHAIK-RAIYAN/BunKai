/**
 * OpenAI-compatible chat adapter for OpenRouter, Gemini, Groq, Cerebras,
 * Mistral, OpenAI, Custom endpoints, and local Ollama / LM Studio servers.
 * Normative rules: MODEL_PROVIDER_SYSTEM.md §4 & §10.
 */

import { getProviderDefinition } from './catalog.ts'
import {
  ProviderError,
  globalRateLimiter,
  mapHttpError,
  mapThrownError,
  redactSecrets,
} from './errors.ts'
import type { ProviderConfig } from './settings.ts'
import { parseSseStream } from './sse.ts'
import type {
  AdapterCallContext,
  ChatAdapter,
  ChatDelta,
  ChatRequest,
  ModelInfo,
  ProviderDefinition,
  TestResult,
} from './types.ts'

type LocalFetchInit = RequestInit & { targetAddressSpace?: 'local' }

function normalizeBaseUrl(raw?: string): string {
  return (raw ?? '').trim().replace(/\/+$/, '')
}

function isLocalhostUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '::1'
  } catch {
    return false
  }
}

function buildHeaders(
  provider: ProviderDefinition,
  apiKey: string | null,
  includeContentType: boolean,
): Record<string, string> {
  const headers: Record<string, string> = {}
  if (includeContentType) {
    headers['Content-Type'] = 'application/json'
  }
  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`
  }

  // CRITICAL: Google Gemini CORS preflight fails with 403 if any header
  // other than Authorization and Content-Type is sent.
  if (provider.id === 'gemini') {
    return headers
  }

  if (provider.capabilities.extraHeaders) {
    for (const [k, v] of Object.entries(provider.capabilities.extraHeaders)) {
      headers[k] = v
    }
  }
  if (provider.id === 'openrouter' && typeof globalThis.location?.origin === 'string') {
    headers['HTTP-Referer'] = globalThis.location.origin
  }
  return headers
}

function buildFetchInit(
  baseUrl: string,
  init: RequestInit,
): LocalFetchInit {
  if (isLocalhostUrl(baseUrl)) {
    return { ...init, targetAddressSpace: 'local' }
  }
  return init
}

function buildChatBody(
  req: ChatRequest,
  provider: ProviderDefinition,
  stream: boolean,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: req.model,
    messages: req.messages,
    max_tokens: req.maxTokens,
    temperature: req.temperature,
    stream,
  }
  if (req.topP !== undefined && provider.capabilities.sendTopP) {
    body.top_p = req.topP
  }
  if (req.json && provider.capabilities.jsonMode) {
    body.response_format = { type: 'json_object' }
  }
  if (stream && provider.capabilities.streamOptionsUsage) {
    body.stream_options = { include_usage: true }
  }
  return body
}

interface OpenAiChunk {
  choices?: Array<{
    delta?: { content?: string | null }
    message?: { content?: string | null }
    finish_reason?: string | null
  }>
  usage?: {
    prompt_tokens?: number
    completion_tokens?: number
    input_tokens?: number
    output_tokens?: number
  }
  error?: { message?: string; code?: string | number }
}

interface RawModelEntry {
  id?: string
  name?: string
  context_length?: number
  context_window?: number
  pricing?: { prompt?: string | number; completion?: string | number }
}

export function createOpenAiCompatibleAdapter(fetchImpl: typeof fetch = fetch): ChatAdapter {
  async function* streamChat(
    req: ChatRequest,
    signal: AbortSignal,
    ctx: AdapterCallContext,
  ): AsyncIterable<ChatDelta> {
    const baseUrl = normalizeBaseUrl(ctx.config.baseUrl ?? ctx.provider.baseUrl)
    if (!baseUrl) {
      throw new ProviderError({
        code: 'BAD_REQUEST',
        message: `${ctx.provider.displayName} is missing a base URL.`,
        providerId: ctx.provider.id,
        retryable: false,
      })
    }

    if (ctx.provider.limits?.rpm) {
      await globalRateLimiter.acquire(ctx.provider.id, ctx.provider.limits.rpm, signal)
    }

    const headers = buildHeaders(ctx.provider, ctx.apiKey, true)
    const body = JSON.stringify(buildChatBody(req, ctx.provider, true))

    let res: Response
    try {
      res = await fetchImpl(
        `${baseUrl}/chat/completions`,
        buildFetchInit(baseUrl, {
          method: 'POST',
          headers,
          body,
          signal,
        }),
      )
    } catch (err) {
      throw mapThrownError(err, ctx.provider.id, baseUrl)
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      throw mapHttpError(
        res.status,
        errText,
        ctx.provider.id,
        res.headers.get('retry-after'),
      )
    }

    const contentType = res.headers.get('content-type') ?? ''
    if (contentType.includes('application/json') || !res.body) {
      const json = (await res.json()) as OpenAiChunk
      const text = json.choices?.[0]?.message?.content ?? ''
      if (text) {
        yield { type: 'text', text }
      }
      yield {
        type: 'done',
        finishReason: json.choices?.[0]?.finish_reason ?? 'stop',
        usage: json.usage
          ? {
              input: json.usage.prompt_tokens ?? json.usage.input_tokens,
              output: json.usage.completion_tokens ?? json.usage.output_tokens,
            }
          : undefined,
      }
      return
    }

    let finishReason: string | undefined
    let usage: { input?: number; output?: number } | undefined

    try {
      for await (const evt of parseSseStream(res.body)) {
        if (signal.aborted) {
          throw new ProviderError({
            code: 'ABORTED',
            message: 'Request cancelled.',
            providerId: ctx.provider.id,
            retryable: false,
          })
        }
        let parsed: OpenAiChunk
        try {
          parsed = JSON.parse(evt.data) as OpenAiChunk
        } catch {
          continue
        }

        if (parsed.error?.message) {
          throw new ProviderError({
            code: 'PROVIDER_UNAVAILABLE',
            message: parsed.error.message,
            providerId: ctx.provider.id,
            retryable: true,
          })
        }

        const choice = parsed.choices?.[0]
        const deltaText = choice?.delta?.content
        if (typeof deltaText === 'string' && deltaText.length > 0) {
          yield { type: 'text', text: deltaText }
        }
        if (choice?.finish_reason) {
          finishReason = choice.finish_reason
        }
        if (parsed.usage) {
          usage = {
            input: parsed.usage.prompt_tokens ?? parsed.usage.input_tokens,
            output: parsed.usage.completion_tokens ?? parsed.usage.output_tokens,
          }
        }
      }
    } catch (err) {
      if (err instanceof ProviderError) throw err
      throw mapThrownError(err, ctx.provider.id, baseUrl)
    }

    yield { type: 'done', finishReason, usage }
  }

  async function complete(
    req: ChatRequest,
    signal: AbortSignal,
    ctx: AdapterCallContext,
  ): Promise<string> {
    const baseUrl = normalizeBaseUrl(ctx.config.baseUrl ?? ctx.provider.baseUrl)
    if (!baseUrl) {
      throw new ProviderError({
        code: 'BAD_REQUEST',
        message: `${ctx.provider.displayName} is missing a base URL.`,
        providerId: ctx.provider.id,
        retryable: false,
      })
    }

    if (ctx.provider.limits?.rpm) {
      await globalRateLimiter.acquire(ctx.provider.id, ctx.provider.limits.rpm, signal)
    }

    const headers = buildHeaders(ctx.provider, ctx.apiKey, true)
    const body = JSON.stringify(buildChatBody(req, ctx.provider, false))

    let res: Response
    try {
      res = await fetchImpl(
        `${baseUrl}/chat/completions`,
        buildFetchInit(baseUrl, {
          method: 'POST',
          headers,
          body,
          signal,
        }),
      )
    } catch (err) {
      throw mapThrownError(err, ctx.provider.id, baseUrl)
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      throw mapHttpError(
        res.status,
        errText,
        ctx.provider.id,
        res.headers.get('retry-after'),
      )
    }

    const json = (await res.json()) as OpenAiChunk
    return json.choices?.[0]?.message?.content ?? ''
  }

  async function listModels(
    cfg: ProviderConfig,
    apiKey: string | null,
    signal: AbortSignal,
  ): Promise<ModelInfo[]> {
    const def = getProviderDefinition(cfg.providerId, cfg)
    const baseUrl = normalizeBaseUrl(cfg.baseUrl ?? def?.baseUrl)
    if (!baseUrl || !def) return []

    const headers = buildHeaders(def, apiKey, false)
    let res: Response
    try {
      res = await fetchImpl(
        `${baseUrl}/models`,
        buildFetchInit(baseUrl, { method: 'GET', headers, signal }),
      )
    } catch (err) {
      throw mapThrownError(err, cfg.providerId, baseUrl)
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      throw mapHttpError(
        res.status,
        errText,
        cfg.providerId,
        res.headers.get('retry-after'),
      )
    }

    const payload = (await res.json()) as {
      data?: RawModelEntry[]
      models?: RawModelEntry[]
    }
    const rawList = payload.data ?? payload.models ?? []
    const out: ModelInfo[] = []
    for (const item of rawList) {
      const rawId = item.id ?? item.name
      if (!rawId) continue
      const id = cfg.providerId === 'gemini' ? rawId.replace(/^models\//, '') : rawId
      if (
        cfg.providerId === 'gemini' &&
        /^(embedding|text-embedding|gemini-embedding|imagen|veo|aqa|lyria)/i.test(id)
      ) {
        continue
      }
      const isFreeOpenRouter =
        cfg.providerId === 'openrouter' &&
        (id.endsWith(':free') ||
          (String(item.pricing?.prompt ?? '') === '0' &&
            String(item.pricing?.completion ?? '') === '0'))
      out.push({
        id,
        label: item.name && item.name !== id ? item.name : id,
        contextWindow: item.context_length ?? item.context_window,
        free: isFreeOpenRouter ? true : undefined,
      })
    }
    if (cfg.providerId === 'gemini') {
      out.sort((a, b) => {
        const aFlash = /flash/i.test(a.id) ? 0 : 1
        const bFlash = /flash/i.test(b.id) ? 0 : 1
        if (aFlash !== bFlash) return aFlash - bFlash
        return b.id.localeCompare(a.id)
      })
    }
    return out
  }

  async function testConnection(
    cfg: ProviderConfig,
    apiKey: string | null,
    signal: AbortSignal,
  ): Promise<TestResult> {
    const def = getProviderDefinition(cfg.providerId, cfg)
    if (!def) {
      return { ok: false, message: `Unknown provider: ${cfg.providerId}` }
    }
    const requiresKey = def.auth.includes('api-key') && !def.auth.includes('none')
    if (requiresKey && !apiKey) {
      return { ok: false, message: 'Enter and save your API key first.' }
    }
    try {
      if (def.capabilities.listModels) {
        const models = await listModels(cfg, apiKey, signal)
        return {
          ok: true,
          message: `Connected (${models.length} model${models.length === 1 ? '' : 's'} available).`,
          models,
        }
      }
      const model = cfg.modelId ?? def.suggestedModels[0]?.id ?? 'default'
      await complete(
        {
          model,
          messages: [{ role: 'user', content: 'Hi' }],
          maxTokens: 1,
          temperature: 0,
        },
        signal,
        { provider: def, config: cfg, apiKey },
      )
      return { ok: true, message: 'Connected.' }
    } catch (err) {
      const status = err instanceof ProviderError ? err.status : undefined
      return {
        ok: false,
        message: redactSecrets(err instanceof Error ? err.message : String(err)),
        status,
      }
    }
  }

  return {
    id: 'openai-compatible',
    streamChat,
    complete,
    listModels,
    testConnection,
  }
}

export const openaiCompatibleAdapter = createOpenAiCompatibleAdapter()
