import test from 'node:test'
import assert from 'node:assert/strict'
import {
  mapHttpError,
  mapThrownError,
  parseRetryAfterMs,
  redactSecrets,
} from '../src/rag/providers/errors.ts'

test('Errors: HTTP status and message mapping matches spec', () => {
  assert.strictEqual(mapHttpError(401, 'bad key', 'openai').code, 'AUTH')
  assert.strictEqual(mapHttpError(403, 'invalid api key', 'gemini').code, 'AUTH')
  assert.strictEqual(mapHttpError(403, 'Country not supported in region', 'gemini').code, 'FORBIDDEN_REGION')
  assert.strictEqual(mapHttpError(404, 'model not found', 'openrouter').code, 'MODEL_NOT_FOUND')
  assert.strictEqual(mapHttpError(429, 'You exceeded your current quota', 'openai').code, 'QUOTA_EXHAUSTED')
  assert.strictEqual(mapHttpError(429, 'Too many requests', 'groq', '5').code, 'RATE_LIMIT')
  assert.strictEqual(mapHttpError(429, 'Too many requests', 'groq', '5').retryAfterMs, 5000)
  assert.strictEqual(mapHttpError(400, 'maximum context length exceeded', 'openai').code, 'CONTEXT_TOO_LONG')
  assert.strictEqual(mapHttpError(400, 'bad json', 'openai').code, 'BAD_REQUEST')
  assert.strictEqual(mapHttpError(503, 'overloaded', 'anthropic').code, 'PROVIDER_UNAVAILABLE')
})

test('Errors: key redaction, Retry-After HTTP-date, and network mapping', () => {
  const redacted = redactSecrets('Failed with sk-1234567890abcdef and AIzaSyAbCdEfGhIjKlMnOp')
  assert.ok(!redacted.includes('1234567890'))
  assert.ok(!redacted.includes('AIzaSy'))
  assert.ok(redacted.includes('[redacted]'))

  const futureDate = new Date(Date.now() + 8000).toUTCString()
  const ms = parseRetryAfterMs(futureDate)
  assert.ok(ms !== undefined && ms >= 5000 && ms <= 9000)

  const localErr = mapThrownError(new TypeError('Failed to fetch'), 'custom:1', 'http://127.0.0.1:11434/v1')
  assert.strictEqual(localErr.code, 'LOCAL_SERVER_UNREACHABLE')

  const corsErr = mapThrownError(new TypeError('Failed to fetch'), 'gemini', 'https://generativelanguage.googleapis.com')
  assert.strictEqual(corsErr.code, 'CORS_OR_NETWORK')
})
