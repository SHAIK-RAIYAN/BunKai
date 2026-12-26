/**
 * Normalized provider error mapping, key redaction, retry/backoff with injected clock,
 * and client-side RPM token bucket.
 * Normative rules: MODEL_PROVIDER_SYSTEM.md §9.
 */

export type ProviderErrorCode =
  | 'AUTH'
  | 'FORBIDDEN_REGION'
  | 'MODEL_NOT_FOUND'
  | 'RATE_LIMIT'
  | 'QUOTA_EXHAUSTED'
  | 'CONTEXT_TOO_LONG'
  | 'BAD_REQUEST'
  | 'PROVIDER_UNAVAILABLE'
  | 'TIMEOUT'
  | 'NETWORK'
  | 'OFFLINE'
  | 'CORS_OR_NETWORK'
  | 'LOCAL_SERVER_UNREACHABLE'
  | 'WEBGPU_UNAVAILABLE'
  | 'LOCAL_MODEL_LOAD_FAILED'
  | 'ABORTED'
  | 'UNKNOWN'

export class ProviderError extends Error {
  code: ProviderErrorCode
  status?: number
  retryAfterMs?: number
  retryable: boolean
  providerId: string

  constructor(opts: {
    code: ProviderErrorCode
    message: string
    providerId: string
    retryable: boolean
    status?: number
    retryAfterMs?: number
  }) {
    super(redactSecrets(opts.message))
    this.name = 'ProviderError'
    this.code = opts.code
    this.providerId = opts.providerId
    this.retryable = opts.retryable
    this.status = opts.status
    this.retryAfterMs = opts.retryAfterMs
  }
}

const KEY_REDACT_RE = /(sk-|AIza|gsk_|csk-|sk-or-)[A-Za-z0-9_-]{8,}/g

export function redactSecrets(text: string): string {
  return text.replace(KEY_REDACT_RE, '[redacted]')
}

export function parseRetryAfterMs(headerValue: string | null | undefined): number | undefined {
  if (!headerValue) return undefined
  const trimmed = headerValue.trim()
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const secs = Number(trimmed)
    return Number.isFinite(secs) && secs >= 0 ? Math.round(secs * 1000) : undefined
  }
  const dateMs = Date.parse(trimmed)
  if (!Number.isNaN(dateMs)) {
    const delta = dateMs - Date.now()
    return delta > 0 ? delta : 0
  }
  return undefined
}

function extractReadableHttpError(rawBody: string, status: number): string {
  const trimmed = (rawBody ?? '').trim()
  if (!trimmed) return `HTTP ${status}`
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: { message?: string; status?: string } | string
        message?: string
      }
      if (typeof parsed?.error === 'string' && parsed.error.trim()) {
        return parsed.error.trim()
      }
      if (parsed?.error && typeof parsed.error === 'object' && typeof parsed.error.message === 'string') {
        return parsed.error.message.trim()
      }
      if (typeof parsed?.message === 'string' && parsed.message.trim()) {
        return parsed.message.trim()
      }
    } catch {
      // Fall through to raw string
    }
  }
  return trimmed
}

export function mapHttpError(
  status: number,
  bodyMessage: string,
  providerId: string,
  retryAfterHeader?: string | null,
): ProviderError {
  const extracted = extractReadableHttpError(bodyMessage, status)
  const msg = redactSecrets(extracted || `HTTP ${status}`)
  const lower = msg.toLowerCase()
  const retryAfterMs = parseRetryAfterMs(retryAfterHeader)

  if (status === 401) {
    return new ProviderError({ code: 'AUTH', status, message: msg, retryable: false, providerId })
  }

  if (status === 403) {
    if (/(location|region|country|territory|geo)/i.test(lower)) {
      return new ProviderError({
        code: 'FORBIDDEN_REGION',
        status,
        message: msg,
        retryable: false,
        providerId,
      })
    }
    return new ProviderError({ code: 'AUTH', status, message: msg, retryable: false, providerId })
  }

  if (status === 404 || /model not found/i.test(lower)) {
    return new ProviderError({
      code: 'MODEL_NOT_FOUND',
      status,
      message: msg,
      retryable: false,
      providerId,
    })
  }

  if (status === 429) {
    if (/(quota|exceeded your current quota|insufficient|billing|credits)/i.test(lower)) {
      return new ProviderError({
        code: 'QUOTA_EXHAUSTED',
        status,
        message: msg,
        retryable: false,
        providerId,
      })
    }
    return new ProviderError({
      code: 'RATE_LIMIT',
      status,
      message: msg,
      retryAfterMs,
      retryable: true,
      providerId,
    })
  }

  if (status === 400 || status === 413) {
    if (/(context|token|too long|maximum|length)/i.test(lower)) {
      return new ProviderError({
        code: 'CONTEXT_TOO_LONG',
        status,
        message: msg,
        retryable: true,
        providerId,
      })
    }
    return new ProviderError({
      code: 'BAD_REQUEST',
      status,
      message: msg,
      retryable: false,
      providerId,
    })
  }

  if (status === 500 || status === 502 || status === 503 || status === 504 || status === 529) {
    return new ProviderError({
      code: 'PROVIDER_UNAVAILABLE',
      status,
      message: msg,
      retryAfterMs,
      retryable: true,
      providerId,
    })
  }

  return new ProviderError({
    code: 'UNKNOWN',
    status,
    message: msg,
    retryable: false,
    providerId,
  })
}

export function mapThrownError(
  err: unknown,
  providerId: string,
  baseUrl?: string,
): ProviderError {
  if (err instanceof ProviderError) return err

  if (err && typeof err === 'object' && 'name' in err && (err as { name: string }).name === 'AbortError') {
    return new ProviderError({
      code: 'ABORTED',
      message: 'Request aborted.',
      retryable: false,
      providerId,
    })
  }

  if (err instanceof TypeError) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return new ProviderError({
        code: 'OFFLINE',
        message: 'You appear to be offline.',
        retryable: false,
        providerId,
      })
    }
    if (baseUrl && /^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?/i.test(baseUrl)) {
      return new ProviderError({
        code: 'LOCAL_SERVER_UNREACHABLE',
        message: `Could not reach local server at ${baseUrl}.`,
        retryable: false,
        providerId,
      })
    }
    return new ProviderError({
      code: 'CORS_OR_NETWORK',
      message: `Couldn't reach ${providerId}.`,
      retryable: true,
      providerId,
    })
  }

  const msg = err instanceof Error ? err.message : 'Unknown provider error'
  return new ProviderError({
    code: 'UNKNOWN',
    message: msg,
    retryable: false,
    providerId,
  })
}

export function isFallbackEligible(code: ProviderErrorCode): boolean {
  return (
    code === 'RATE_LIMIT' ||
    code === 'QUOTA_EXHAUSTED' ||
    code === 'PROVIDER_UNAVAILABLE' ||
    code === 'TIMEOUT' ||
    code === 'OFFLINE' ||
    code === 'CORS_OR_NETWORK'
  )
}

export interface RetryDeps {
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  random?: () => number
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * Retries a pre-first-token operation up to 2 times with 1s -> 3s (+0..300ms jitter),
 * honoring Retry-After <= 20s.
 */
export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  opts: {
    signal?: AbortSignal
    canRetry?: () => boolean
    deps?: RetryDeps
  } = {},
): Promise<T> {
  const sleep = opts.deps?.sleep ?? defaultSleep
  const random = opts.deps?.random ?? Math.random
  const baseDelays = [1000, 3000]

  let attempt = 0
  while (true) {
    try {
      return await fn(attempt)
    } catch (err) {
      const canRetryHere = opts.canRetry ? opts.canRetry() : true
      const isRetryable =
        err instanceof ProviderError && err.retryable && err.code !== 'CONTEXT_TOO_LONG'

      if (!canRetryHere || !isRetryable || attempt >= 2 || opts.signal?.aborted) {
        throw err
      }

      let delayMs = baseDelays[attempt] + Math.floor(random() * 300)
      if (err.retryAfterMs !== undefined && err.retryAfterMs <= 20000) {
        delayMs = Math.max(0, err.retryAfterMs)
      }

      attempt++
      await sleep(delayMs, opts.signal)
    }
  }
}

/**
 * Client-side token-bucket RPM limiter to prevent self-inflicted 429s during batch tasks.
 */
export class ProviderRateLimiter {
  private lastCallByProvider = new Map<string, number>()

  async acquire(
    providerId: string,
    rpm: number | undefined,
    signal?: AbortSignal,
    sleepFn: (ms: number, signal?: AbortSignal) => Promise<void> = defaultSleep,
  ): Promise<void> {
    if (!rpm || rpm <= 0) return
    const minIntervalMs = Math.ceil(60000 / rpm)
    const now = Date.now()
    const last = this.lastCallByProvider.get(providerId) || 0
    const waitMs = last + minIntervalMs - now
    if (waitMs > 0) {
      await sleepFn(waitMs, signal)
    }
    this.lastCallByProvider.set(providerId, Date.now())
  }
}

export const globalRateLimiter = new ProviderRateLimiter()
