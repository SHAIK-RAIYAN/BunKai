import test from 'node:test'
import assert from 'node:assert/strict'
import { ProviderError, withRetry } from '../src/rag/providers/errors.ts'

test('Retry: retries max 2 times before first token with backoff and Retry-After', async () => {
  const sleeps = []
  let calls = 0
  const result = await withRetry(
    async () => {
      calls++
      if (calls < 3) {
        throw new ProviderError({
          code: 'RATE_LIMIT',
          message: 'slow down',
          providerId: 'groq',
          retryable: true,
        })
      }
      return 'ok'
    },
    {
      deps: {
        sleep: async (ms) => {
          sleeps.push(ms)
        },
        random: () => 0.5,
      },
    },
  )

  assert.strictEqual(result, 'ok')
  assert.strictEqual(calls, 3)
  assert.deepStrictEqual(sleeps, [1150, 3150])
})

test('Retry: honors Retry-After <= 20s and skips retry after first token', async () => {
  const sleeps = []
  let calls = 0
  await assert.rejects(
    withRetry(
      async () => {
        calls++
        throw new ProviderError({
          code: 'RATE_LIMIT',
          message: 'wait',
          providerId: 'groq',
          retryable: true,
          retryAfterMs: 4000,
        })
      },
      {
        canRetry: () => false, // already emitted first token
        deps: {
          sleep: async (ms) => sleeps.push(ms),
        },
      },
    ),
  )
  assert.strictEqual(calls, 1)
  assert.strictEqual(sleeps.length, 0)

  // Retry-After = 4000ms
  let calls2 = 0
  await withRetry(
    async () => {
      calls2++
      if (calls2 === 1) {
        throw new ProviderError({
          code: 'RATE_LIMIT',
          message: 'wait',
          providerId: 'groq',
          retryable: true,
          retryAfterMs: 4000,
        })
      }
      return 'done'
    },
    {
      deps: {
        sleep: async (ms) => sleeps.push(ms),
      },
    },
  )
  assert.deepStrictEqual(sleeps, [4000])
})
