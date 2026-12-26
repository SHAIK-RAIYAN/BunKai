/**
 * Anthropic Messages API adapter (direct browser CORS).
 * Normative rules: MODEL_PROVIDER_SYSTEM.md §4 & TECHNOLOGY_RESEARCH.md.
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
  ChatMessageIn,
  ChatRequest,
  TestResult,
} from './types.ts'

const ANTHROPIC_VERSION = '2023-06-01'

function normalizeBaseUrl(raw?: string): string {
  return (raw ?? 'https://api.anthropic.com').trim().replace(/\/+$/, '')
}

function buildAnthropicHeaders(apiKey: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'anthropic-version': ANTHROPIC_VERSION,
    'anthropic-dangerous-direct-browser-access': 'true',
  }
  if (apiKey) {
    headers['x-api-key'] = apiKey
  }
  return headers
}

export function formatAnthropicMessages(messages: ChatMessageIn[]): {
  system?: string
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
} {
  const systemParts: string[] = []
  const merged: Array<{ role: 'user' | 'assistant'; content: string }> = []

  for (const msg of messages) {
    if (msg.role === 'system') {
      if (msg.content.trim()) systemParts.push(msg.content)
      continue
    }
    const prev = merged[merged.length - 1]
    if (prev && prev.role === msg.role) {
      prev.content = `${prev.content}\n\n${msg.content}`
    } else {
      merged.push({ role: msg.role, content: msg.content })
    }
  }

  return {
    system: systemParts.length > 0 ? systemParts.join('\n\n') : undefined,
    messages: merged,
  }
}

interface AnthropicEventPayload {
  type?: string
  message?: {
    usage?: { input_tokens?: number; output_tokens?: number }
  }
  delta?: {
    type?: string
    text?: string
    stop_reason?: string
  }
  usage?: {
    input_tokens?: number
    output_tokens?: number
  }
  error?: {
    type?: string
    message?: string
  }
}

interface AnthropicCompleteResponse {
  content?: Array<{ type?: string; text?: string }>
  stop_reason?: string
  usage?: { input_tokens?: number; output_tokens?: number }
}

export function createAnthropicAdapter(fetchImpl: typeof fetch = fetch): ChatAdapter {
  async function* streamChat(
    req: ChatRequest,
    signal: AbortSignal,
    ctx: AdapterCallContext,
  ): AsyncIterable<ChatDelta> {
    const baseUrl = normalizeBaseUrl(ctx.config.baseUrl ?? ctx.provider.baseUrl)
    if (ctx.provider.limits?.rpm) {
      await globalRateLimiter.acquire(ctx.provider.id, ctx.provider.limits.rpm, signal)
    }

    const formatted = formatAnthropicMessages(req.messages)
    const bodyObj: Record<string, unknown> = {
      model: req.model,
      messages: formatted.messages,
      max_tokens: req.maxTokens,
      temperature: req.temperature,
      stream: true,
    }
    if (formatted.system) {
      bodyObj.system = formatted.system
    }
    if (req.topP !== undefined && ctx.provider.capabilities.sendTopP) {
      bodyObj.top_p = req.topP
    }

    let res: Response
    try {
      res = await fetchImpl(`${baseUrl}/v1/messages`, {
        method: 'POST',
        headers: buildAnthropicHeaders(ctx.apiKey),
        body: JSON.stringify(bodyObj),
        signal,
      })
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

    if (!res.body) {
      throw new ProviderError({
        code: 'PROVIDER_UNAVAILABLE',
        message: 'Empty response body from Anthropic.',
        providerId: ctx.provider.id,
        retryable: true,
      })
    }

    let inputTokens: number | undefined
    let outputTokens: number | undefined
    let finishReason: string | undefined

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
        let payload: AnthropicEventPayload
        try {
          payload = JSON.parse(evt.data) as AnthropicEventPayload
        } catch {
          continue
        }

        const evtType = payload.type ?? evt.event
        if (evtType === 'error' && payload.error?.message) {
          throw new ProviderError({
            code: 'PROVIDER_UNAVAILABLE',
            message: payload.error.message,
            providerId: ctx.provider.id,
            retryable: true,
          })
        }
        if (evtType === 'message_start' && payload.message?.usage) {
          inputTokens = payload.message.usage.input_tokens
        } else if (
          evtType === 'content_block_delta' &&
          payload.delta?.type === 'text_delta' &&
          typeof payload.delta.text === 'string' &&
          payload.delta.text.length > 0
        ) {
          yield { type: 'text', text: payload.delta.text }
        } else if (evtType === 'message_delta') {
          if (payload.delta?.stop_reason) {
            finishReason = payload.delta.stop_reason
          }
          if (payload.usage?.output_tokens !== undefined) {
            outputTokens = payload.usage.output_tokens
          }
        }
      }
    } catch (err) {
      if (err instanceof ProviderError) throw err
      throw mapThrownError(err, ctx.provider.id, baseUrl)
    }

    yield {
      type: 'done',
      finishReason,
      usage:
        inputTokens !== undefined || outputTokens !== undefined
          ? { input: inputTokens, output: outputTokens }
          : undefined,
    }
  }

  async function complete(
    req: ChatRequest,
    signal: AbortSignal,
    ctx: AdapterCallContext,
  ): Promise<string> {
    const baseUrl = normalizeBaseUrl(ctx.config.baseUrl ?? ctx.provider.baseUrl)
    if (ctx.provider.limits?.rpm) {
      await globalRateLimiter.acquire(ctx.provider.id, ctx.provider.limits.rpm, signal)
    }

    const formatted = formatAnthropicMessages(req.messages)
    const bodyObj: Record<string, unknown> = {
      model: req.model,
      messages: formatted.messages,
      max_tokens: req.maxTokens,
      temperature: req.temperature,
      stream: false,
    }
    if (formatted.system) {
      bodyObj.system = formatted.system
    }

    let res: Response
    try {
      res = await fetchImpl(`${baseUrl}/v1/messages`, {
        method: 'POST',
        headers: buildAnthropicHeaders(ctx.apiKey),
        body: JSON.stringify(bodyObj),
        signal,
      })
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

    const json = (await res.json()) as AnthropicCompleteResponse
    return (json.content ?? [])
      .filter((c) => c.type === 'text' && typeof c.text === 'string')
      .map((c) => c.text as string)
      .join('')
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
    if (!apiKey) {
      return { ok: false, message: 'Enter and save your API key first.' }
    }
    const model = cfg.modelId ?? def.suggestedModels[0]?.id ?? 'claude-haiku-5-5'
    try {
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
    id: 'anthropic',
    streamChat,
    complete,
    testConnection,
  }
}

export const anthropicAdapter = createAnthropicAdapter()
