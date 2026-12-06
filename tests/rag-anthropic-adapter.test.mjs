import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createAnthropicAdapter,
  formatAnthropicMessages,
} from '../src/rag/providers/anthropic.ts'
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

test('Anthropic adapter: extracts system messages and merges consecutive same-role turns', () => {
  const formatted = formatAnthropicMessages([
    { role: 'system', content: 'Rule 1' },
    { role: 'system', content: 'Rule 2' },
    { role: 'user', content: 'U1' },
    { role: 'user', content: 'U2' },
    { role: 'assistant', content: 'A1' },
  ])
  assert.equal(formatted.system, 'Rule 1\n\nRule 2')
  assert.deepEqual(formatted.messages, [
    { role: 'user', content: 'U1\n\nU2' },
    { role: 'assistant', content: 'A1' },
  ])
})

test('Anthropic adapter: sends dangerous-direct-browser-access header and parses SSE', async () => {
  const seen = []
  const fakeFetch = async (url, init) => {
    seen.push({ url, init })
    const body = streamFromStrings([
      'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":12}}}\n\n',
      'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi "}}\n\n',
      'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"there"}}\n\n',
      'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":4}}\n\n',
    ])
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
    })
  }

  const adapter = createAnthropicAdapter(fakeFetch)
  const anthropic = getProviderDefinition('anthropic')
  assert.ok(anthropic)

  const deltas = []
  for await (const d of adapter.streamChat(
    {
      model: 'claude-haiku-4-5',
      messages: [
        { role: 'system', content: 'Be brief.' },
        { role: 'user', content: 'Hello' },
      ],
      maxTokens: 64,
      temperature: 0.2,
    },
    new AbortController().signal,
    {
      provider: anthropic,
      config: { providerId: 'anthropic', enabled: true },
      apiKey: 'sk-ant-test12345678',
    },
  )) {
    deltas.push(d)
  }

  assert.equal(seen[0].init.headers['anthropic-dangerous-direct-browser-access'], 'true')
  assert.equal(seen[0].init.headers['anthropic-version'], '2023-06-01')
  assert.equal(seen[0].init.headers['x-api-key'], 'sk-ant-test12345678')
  assert.deepEqual(deltas[0], { type: 'text', text: 'Hi ' })
  assert.deepEqual(deltas[1], { type: 'text', text: 'there' })
  assert.deepEqual(deltas[2], {
    type: 'done',
    finishReason: 'end_turn',
    usage: { input: 12, output: 4 },
  })
})
