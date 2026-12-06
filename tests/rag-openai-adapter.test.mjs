import test from 'node:test'
import assert from 'node:assert/strict'
import { createOpenAiCompatibleAdapter } from '../src/rag/providers/openaiCompatible.ts'
import { getProviderDefinition } from '../src/rag/providers/catalog.ts'

function streamFromStrings(chunks) {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk))
      }
      controller.close()
    },
  })
}

test('OpenAI-compatible adapter: streams SSE deltas and usage, respects Gemini minimal headers', async () => {
  const seen = []
  const fakeFetch = async (url, init) => {
    seen.push({ url, init })
    const body = streamFromStrings([
      'data: {"choices":[{"delta":{"content":"Hello "}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"world"},"finish_reason":"stop"}],"usage":{"prompt_tokens":10,"completion_tokens":2}}\n\n',
      'data: [DONE]\n\n',
    ])
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
    })
  }

  const adapter = createOpenAiCompatibleAdapter(fakeFetch)
  const gemini = getProviderDefinition('gemini')
  assert.ok(gemini)

  const deltas = []
  for await (const d of adapter.streamChat(
    {
      model: 'gemini-3.5-flash-lite',
      messages: [{ role: 'user', content: 'Hi' }],
      maxTokens: 64,
      temperature: 0.2,
    },
    new AbortController().signal,
    {
      provider: gemini,
      config: { providerId: 'gemini', enabled: true },
      apiKey: 'AIzaTestKey12345678',
    },
  )) {
    deltas.push(d)
  }

  assert.equal(deltas.length, 3)
  assert.deepEqual(deltas[0], { type: 'text', text: 'Hello ' })
  assert.deepEqual(deltas[1], { type: 'text', text: 'world' })
  assert.equal(deltas[2].type, 'done')
  assert.deepEqual(deltas[2].usage, { input: 10, output: 2 })

  // Gemini MUST ONLY send Authorization and Content-Type (CORS preflight rule)
  const headers = seen[0].init.headers
  assert.deepEqual(Object.keys(headers).sort(), ['Authorization', 'Content-Type'])
})

test('OpenAI-compatible adapter: non-stream JSON fallback and localhost targetAddressSpace', async () => {
  const seen = []
  const fakeFetch = async (url, init) => {
    seen.push({ url, init })
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: 'Local answer' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 5, completion_tokens: 3 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }

  const adapter = createOpenAiCompatibleAdapter(fakeFetch)
  const ollama = getProviderDefinition('custom:ollama', {
    displayName: 'Ollama',
    baseUrl: 'http://127.0.0.1:11434/v1',
  })
  assert.ok(ollama)

  const deltas = []
  for await (const d of adapter.streamChat(
    {
      model: 'llama3.2',
      messages: [{ role: 'user', content: 'Hi' }],
      maxTokens: 64,
      temperature: 0.2,
    },
    new AbortController().signal,
    {
      provider: ollama,
      config: {
        providerId: 'custom:ollama',
        enabled: true,
        baseUrl: 'http://127.0.0.1:11434/v1',
      },
      apiKey: null,
    },
  )) {
    deltas.push(d)
  }

  assert.equal(deltas[0].text, 'Local answer')
  assert.equal(seen[0].init.targetAddressSpace, 'local')
})

test('OpenAI-compatible adapter: listModels strips Gemini models/ prefix and detects OpenRouter free models', async () => {
  const fakeFetch = async (url) => {
    if (url.includes('generativelanguage.googleapis.com')) {
      return new Response(
        JSON.stringify({
          data: [{ id: 'models/gemini-3.5-flash-lite' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    return new Response(
      JSON.stringify({
        data: [
          { id: 'meta-llama/llama-3.2:free', name: 'Llama 3.2 Free', context_length: 8192 },
          { id: 'paid/model', pricing: { prompt: '0.001', completion: '0.002' } },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }

  const adapter = createOpenAiCompatibleAdapter(fakeFetch)
  const geminiModels = await adapter.listModels(
    { providerId: 'gemini', enabled: true },
    'AIzaTestKey12345678',
    new AbortController().signal,
  )
  assert.equal(geminiModels[0].id, 'gemini-3.5-flash-lite')

  const orModels = await adapter.listModels(
    { providerId: 'openrouter', enabled: true },
    'sk-or-test12345678',
    new AbortController().signal,
  )
  assert.equal(orModels[0].free, true)
  assert.equal(orModels[1].free, undefined)
})
